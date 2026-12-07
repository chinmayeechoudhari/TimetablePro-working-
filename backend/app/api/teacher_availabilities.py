from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.models import TeacherAvailability, TeacherDateUnavailability
from app.schemas.teacher_availability import (
    TeacherAvailabilityCreate,
    TeacherAvailabilityRead,
    TeacherAvailabilityUpdate,
    TeacherDateUnavailabilityCreate,
    TeacherDateUnavailabilityRead,
)

router = APIRouter(prefix="/teacher-availabilities", tags=["teacher-availabilities"])


def _dump_payload(payload):
    if hasattr(payload, "model_dump"):
        return payload.model_dump(exclude_unset=True)
    return payload.dict(exclude_unset=True)


@router.get("", response_model=List[TeacherAvailabilityRead])
def get_teacher_availabilities(db: Session = Depends(get_db)):
    items = db.query(TeacherAvailability).all()
    return [
        TeacherAvailabilityRead(
            teacher_id=i.teacher_id,
            slot_id=i.slot_id,
            is_available=i.is_available,
        )
        for i in items
    ]


@router.get("/dates", response_model=List[TeacherDateUnavailabilityRead])
def get_teacher_date_unavailabilities(
    teacher_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(TeacherDateUnavailability)
    if teacher_id is not None:
        q = q.filter(TeacherDateUnavailability.teacher_id == teacher_id)
    items = q.order_by(TeacherDateUnavailability.date, TeacherDateUnavailability.slot_id).all()
    return [
        TeacherDateUnavailabilityRead(
            teacher_id=i.teacher_id,
            date=i.date,
            slot_id=i.slot_id,
            is_available=i.is_available,
            reason=i.reason,
        )
        for i in items
    ]


@router.post("/dates", response_model=TeacherDateUnavailabilityRead, status_code=201)
def create_teacher_date_unavailability(payload: TeacherDateUnavailabilityCreate, db: Session = Depends(get_db)):
    data = _dump_payload(payload)
    item = db.query(TeacherDateUnavailability).filter(
        TeacherDateUnavailability.teacher_id == data["teacher_id"],
        TeacherDateUnavailability.date == data["date"],
        TeacherDateUnavailability.slot_id == data["slot_id"],
    ).first()
    if item:
        item.is_available = data.get("is_available", False)
        item.reason = data.get("reason")
        db.commit()
    else:
        item = TeacherDateUnavailability(**data)
        db.add(item)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            item = db.query(TeacherDateUnavailability).filter(
                TeacherDateUnavailability.teacher_id == data["teacher_id"],
                TeacherDateUnavailability.date == data["date"],
                TeacherDateUnavailability.slot_id == data["slot_id"],
            ).first()
            if item:
                item.is_available = data.get("is_available", False)
                item.reason = data.get("reason")
                db.commit()
    db.refresh(item)
    return TeacherDateUnavailabilityRead(
        teacher_id=item.teacher_id,
        date=item.date,
        slot_id=item.slot_id,
        is_available=item.is_available,
        reason=item.reason,
    )


@router.delete("/dates/{teacher_id}/{target_date}/{slot_id}", response_model=TeacherDateUnavailabilityRead)
def delete_teacher_date_unavailability(
    teacher_id: int,
    target_date: date,
    slot_id: int,
    db: Session = Depends(get_db),
):
    item = db.query(TeacherDateUnavailability).filter(
        TeacherDateUnavailability.teacher_id == teacher_id,
        TeacherDateUnavailability.date == target_date,
        TeacherDateUnavailability.slot_id == slot_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Date-specific unavailability not found")
    deleted = TeacherDateUnavailabilityRead(
        teacher_id=item.teacher_id,
        date=item.date,
        slot_id=item.slot_id,
        is_available=item.is_available,
        reason=item.reason,
    )
    db.delete(item)
    db.commit()
    return deleted


@router.get("/{teacher_id}/{slot_id}", response_model=TeacherAvailabilityRead)
def get_teacher_availability(teacher_id: int, slot_id: int, db: Session = Depends(get_db)):
    item = db.query(TeacherAvailability).filter(
        TeacherAvailability.teacher_id == teacher_id,
        TeacherAvailability.slot_id == slot_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="TeacherAvailability not found")
    return TeacherAvailabilityRead(
        teacher_id=item.teacher_id,
        slot_id=item.slot_id,
        is_available=item.is_available,
    )


@router.post("", response_model=TeacherAvailabilityRead, status_code=201)
def create_teacher_availability(payload: TeacherAvailabilityCreate, db: Session = Depends(get_db)):
    data = _dump_payload(payload)
    item = db.query(TeacherAvailability).filter(
        TeacherAvailability.teacher_id == data["teacher_id"],
        TeacherAvailability.slot_id == data["slot_id"],
    ).first()
    
    if item:
        item.is_available = data.get("is_available", False)
    else:
        item = TeacherAvailability(**data)
        db.add(item)
        
    db.commit()
    db.refresh(item)
    return TeacherAvailabilityRead(
        teacher_id=item.teacher_id,
        slot_id=item.slot_id,
        is_available=item.is_available,
    )


@router.put("/{teacher_id}/{slot_id}", response_model=TeacherAvailabilityRead)
def update_teacher_availability(teacher_id: int, slot_id: int, payload: TeacherAvailabilityUpdate, db: Session = Depends(get_db)):
    item = db.query(TeacherAvailability).filter(
        TeacherAvailability.teacher_id == teacher_id,
        TeacherAvailability.slot_id == slot_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="TeacherAvailability not found")
    data = _dump_payload(payload)
    for field, value in data.items():
        setattr(item, field, value)
    db.add(item)
    db.commit()
    db.refresh(item)
    return TeacherAvailabilityRead(
        teacher_id=item.teacher_id,
        slot_id=item.slot_id,
        is_available=item.is_available,
    )


@router.delete("/{teacher_id}/{slot_id}", response_model=TeacherAvailabilityRead)
def delete_teacher_availability(teacher_id: int, slot_id: int, db: Session = Depends(get_db)):
    item = db.query(TeacherAvailability).filter(
        TeacherAvailability.teacher_id == teacher_id,
        TeacherAvailability.slot_id == slot_id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="TeacherAvailability not found")
    deleted = TeacherAvailabilityRead(
        teacher_id=item.teacher_id,
        slot_id=item.slot_id,
        is_available=item.is_available,
    )
    db.delete(item)
    db.commit()
    return deleted