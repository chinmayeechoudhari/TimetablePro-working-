from typing import List
import re

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_db
from app.models.calendar import AcademicTerm
from app.models.models import AcademicGroup, Class, Division

router = APIRouter(prefix="/academic-structure", tags=["academic-structure"])


def _normalize_academic_year(value: str) -> str:
    """Store equivalent AY labels in one stable YYYY-YY format."""
    text = re.sub(r"\s+", "", str(value or "").strip()).replace("–", "-").replace("—", "-").replace("−", "-")
    match = re.fullmatch(r"(\d{4})[-/](\d{2}|\d{4})", text)
    if match:
        start, end = match.groups()
        return f"{start}-{end[-2:]}"
    return text


class YearConfig(BaseModel):
    year_of_study: int = Field(ge=1, le=4)
    division_count: int = Field(ge=1, le=26)


class AcademicStructureCreate(BaseModel):
    # Retained as legacy metadata only; structure identity is global, not per AY.
    academic_year: str | None = None
    department: str
    years: List[YearConfig]


class DepartmentRename(BaseModel):
    old_department: str
    new_department: str
    years: List[YearConfig] | None = None


class AdoptClassRequest(BaseModel):
    class_id: int
    academic_year: str
    department: str
    year_of_study: int = Field(ge=1, le=4)
    division_name: str = Field(min_length=1, max_length=1)


def year_label(year: int) -> str:
    return {1: "1st Year", 2: "2nd Year", 3: "3rd Year", 4: "4th Year"}[year]


def _serialize_group(group: AcademicGroup) -> dict:
    return {
        "group_id": group.group_id,
        "academic_year": group.academic_year,
        "department": group.department,
        "year_of_study": group.year_of_study,
        "divisions": [
            {"division_id": d.division_id, "class_id": d.class_id, "division_name": d.division_name}
            for d in sorted(group.divisions, key=lambda x: x.division_name)
        ],
    }


@router.get("")
def list_structure(db: Session = Depends(get_db)):
    groups = (
        db.query(AcademicGroup)
        .options(selectinload(AcademicGroup.divisions))
        .order_by(AcademicGroup.department, AcademicGroup.year_of_study)
        .all()
    )
    linked_class_ids = {d.class_id for g in groups for d in g.divisions}
    legacy_classes = (
        db.query(Class).filter(~Class.class_id.in_(linked_class_ids)).order_by(Class.class_name).all()
        if linked_class_ids else db.query(Class).order_by(Class.class_name).all()
    )
    return {
        "groups": [_serialize_group(g) for g in groups],
        "legacy_classes": [{"class_id": c.class_id, "class_name": c.class_name} for c in legacy_classes],
    }


@router.post("", status_code=201)
def create_structure(payload: AcademicStructureCreate, db: Session = Depends(get_db)):
    department = payload.department.strip()
    if not department:
        raise HTTPException(status_code=400, detail="Department is required.")

    years = {item.year_of_study: item.division_count for item in payload.years}
    if not years:
        raise HTTPException(status_code=400, detail="Add at least one year with divisions.")

    # The first created department/year grouping is the global record reused
    # by subsequent semesters. Academic year is informational only.
    active_term = db.query(AcademicTerm).filter(AcademicTerm.status == "active").order_by(AcademicTerm.start_date.desc()).first()
    academic_year = _normalize_academic_year(payload.academic_year or (active_term.academic_year if active_term else "Global"))
    created = []
    for year, count in sorted(years.items()):
        existing = db.query(AcademicGroup).filter(
            func.lower(func.trim(AcademicGroup.department)) == department.lower(),
            AcademicGroup.year_of_study == year,
        ).order_by(AcademicGroup.group_id.asc()).first()
        if existing:
            existing_divisions = sorted(existing.divisions, key=lambda item: item.division_name)
            if count < len(existing_divisions):
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"{department} {year_label(year)} already has {len(existing_divisions)} global division(s). "
                        "Divisions are shared across semesters and are not removed by creating another term."
                    ),
                )
            for index in range(len(existing_divisions), count):
                division_name = chr(ord("A") + index)
                class_obj = Class(class_name=f"{department} {year_label(year)} - {division_name}")
                db.add(class_obj)
                db.flush()
                db.add(Division(group_id=existing.group_id, class_id=class_obj.class_id, division_name=division_name))
            created.append(existing)
            continue

        group = AcademicGroup(academic_year=academic_year, department=department, year_of_study=year)
        db.add(group)
        db.flush()
        for index in range(count):
            division_name = chr(ord("A") + index)
            class_obj = Class(class_name=f"{department} {year_label(year)} - {division_name}")
            db.add(class_obj)
            db.flush()
            db.add(Division(group_id=group.group_id, class_id=class_obj.class_id, division_name=division_name))
        created.append(group)

    db.commit()
    return {
        "message": "Global academic structure saved. Existing department/year groups were reused, so classes and divisions were not duplicated across semesters.",
        "groups": [
            {"group_id": g.group_id, "department": g.department, "year_of_study": g.year_of_study,
             "divisions": [d.division_name for d in sorted(g.divisions, key=lambda x: x.division_name)]}
            for g in created
        ],
    }


@router.put("/department")
def update_department(payload: DepartmentRename, db: Session = Depends(get_db)):
    old = payload.old_department.strip()
    new = payload.new_department.strip()
    if not old or not new:
        raise HTTPException(status_code=400, detail="Both department names are required.")
    groups = db.query(AcademicGroup).filter(func.lower(func.trim(AcademicGroup.department)) == old.lower()).all()
    if not groups:
        raise HTTPException(status_code=404, detail="Department not found.")

    # 1. Department rename check
    if old.lower() != new.lower():
        for group in groups:
            duplicate = db.query(AcademicGroup).filter(
                AcademicGroup.group_id != group.group_id,
                func.lower(func.trim(AcademicGroup.department)) == new.lower(),
                AcademicGroup.year_of_study == group.year_of_study,
            ).first()
            if duplicate:
                raise HTTPException(status_code=409, detail=f"{new} already exists for {group.academic_year} {year_label(group.year_of_study)}.")
        for group in groups:
            group.department = new
            for div in group.divisions:
                if div.class_:
                    div.class_.class_name = f"{new} {year_label(group.year_of_study)} - {div.division_name}"

    # 2. Update years and divisions if provided
    if payload.years is not None:
        target_years = {item.year_of_study: item.division_count for item in payload.years if item.division_count > 0}
        if not target_years:
            raise HTTPException(status_code=400, detail="Department must have at least one year configured.")

        active_term = db.query(AcademicTerm).filter(AcademicTerm.status == "active").order_by(AcademicTerm.start_date.desc()).first()
        academic_year = groups[0].academic_year if groups else _normalize_academic_year(active_term.academic_year if active_term else "Global")
        dept_name = new

        for y in range(1, 5):
            target_count = target_years.get(y, 0)
            existing_group = db.query(AcademicGroup).filter(
                func.lower(func.trim(AcademicGroup.department)) == dept_name.lower(),
                AcademicGroup.year_of_study == y,
            ).first()

            if target_count > 0:
                if not existing_group:
                    grp = AcademicGroup(academic_year=academic_year, department=dept_name, year_of_study=y)
                    db.add(grp)
                    db.flush()
                    for index in range(target_count):
                        division_name = chr(ord("A") + index)
                        class_obj = Class(class_name=f"{dept_name} {year_label(y)} - {division_name}")
                        db.add(class_obj)
                        db.flush()
                        db.add(Division(group_id=grp.group_id, class_id=class_obj.class_id, division_name=division_name))
                else:
                    existing_divs = sorted(existing_group.divisions, key=lambda d: d.division_name)
                    current_count = len(existing_divs)
                    if target_count > current_count:
                        for index in range(current_count, target_count):
                            division_name = chr(ord("A") + index)
                            class_obj = Class(class_name=f"{dept_name} {year_label(y)} - {division_name}")
                            db.add(class_obj)
                            db.flush()
                            db.add(Division(group_id=existing_group.group_id, class_id=class_obj.class_id, division_name=division_name))
                    elif target_count < current_count:
                        divs_to_remove = existing_divs[target_count:]
                        from app.models.semester import ScheduledSession
                        for div in divs_to_remove:
                            cls = div.class_
                            db.query(ScheduledSession).filter(ScheduledSession.class_id == div.class_id).delete(synchronize_session=False)
                            db.delete(div)
                            if cls:
                                db.delete(cls)
                    for div in existing_group.divisions:
                        if div.class_:
                            div.class_.class_name = f"{dept_name} {year_label(y)} - {div.division_name}"
            else:
                if existing_group:
                    from app.models.semester import ScheduledSession
                    for div in list(existing_group.divisions):
                        cls = div.class_
                        db.query(ScheduledSession).filter(ScheduledSession.class_id == div.class_id).delete(synchronize_session=False)
                        db.delete(div)
                        if cls:
                            db.delete(cls)
                    db.delete(existing_group)

    db.commit()
    return {"message": f"Department '{new}' and its years/divisions were updated successfully."}


@router.delete("/department")
def remove_department(department: str, db: Session = Depends(get_db)):
    name = department.strip()
    groups = db.query(AcademicGroup).filter(func.lower(func.trim(AcademicGroup.department)) == name.lower()).all()
    if not groups:
        raise HTTPException(status_code=404, detail="Department not found.")

    assignment_count = sum(len(d.assignments) for g in groups for d in g.divisions)
    if assignment_count:
        raise HTTPException(
            status_code=409,
            detail=f"{name} cannot be removed yet because it has {assignment_count} teaching assignment(s). Remove those assignments first.",
        )

    # Delete academic-structure records and their corresponding class records.
    for group in groups:
        for division in list(group.divisions):
            cls = division.class_
            db.delete(division)
            if cls:
                db.delete(cls)
        db.delete(group)
    db.commit()
    return {"message": f"{name} and its classes were removed from academic structure."}


@router.post("/adopt-class")
def adopt_existing_class(payload: AdoptClassRequest, db: Session = Depends(get_db)):
    academic_year = _normalize_academic_year(payload.academic_year)
    department = payload.department.strip()
    division_name = payload.division_name.strip().upper()
    if not academic_year or not department:
        raise HTTPException(status_code=400, detail="Academic year and department are required.")
    if not division_name.isalpha() or len(division_name) != 1:
        raise HTTPException(status_code=400, detail="Division must be a single letter such as A or B.")

    class_obj = db.query(Class).filter(Class.class_id == payload.class_id).first()
    if class_obj is None:
        raise HTTPException(status_code=404, detail="Class not found.")
    if class_obj.division is not None:
        raise HTTPException(status_code=409, detail="This class is already linked to an academic division.")

    group = db.query(AcademicGroup).filter(
        func.lower(func.trim(AcademicGroup.department)) == department.lower(),
        AcademicGroup.year_of_study == payload.year_of_study,
    ).order_by(AcademicGroup.group_id.asc()).first()
    if group is None:
        raise HTTPException(status_code=404, detail=f"Create {department} {year_label(payload.year_of_study)} first, then link the class.")

    duplicate_division = db.query(Division).filter(
        Division.group_id == group.group_id,
        func.lower(Division.division_name) == division_name.lower(),
    ).first()
    if duplicate_division is not None:
        raise HTTPException(status_code=409, detail=f"Division {division_name} already exists in {department} {year_label(payload.year_of_study)}.")

    db.add(Division(group_id=group.group_id, class_id=class_obj.class_id, division_name=division_name))
    db.commit()
    return {"message": f"{class_obj.class_name} linked as {department} {year_label(payload.year_of_study)} - {division_name}."}
