from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_db
from app.models.models import TimeSlot
from app.schemas.timeslot import TimeSlotCreate, TimeSlotRead, TimeSlotUpdate

router = APIRouter(prefix="/timeslots", tags=["timeslots"])


def _dump_payload(payload):
    """
    Support both Pydantic v1 (`dict`) and v2 (`model_dump`) for robustness.
    """
    if hasattr(payload, "model_dump"):
        return payload.model_dump(exclude_unset=True)
    return payload.dict(exclude_unset=True)


@router.get("", response_model=List[TimeSlotRead])
def get_timeslots(db: Session = Depends(get_db)) -> List[TimeSlotRead]:
    timeslots = db.query(TimeSlot).all()
    return [
        TimeSlotRead(slot_id=t.slot_id, day=t.day, period_number=t.period_number)
        for t in timeslots
    ]


@router.get("/{slot_id}", response_model=TimeSlotRead)
def get_timeslot(slot_id: int, db: Session = Depends(get_db)) -> TimeSlotRead:
    timeslot = db.query(TimeSlot).filter(TimeSlot.slot_id == slot_id).first()
    if not timeslot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="TimeSlot not found",
        )
    return TimeSlotRead(
        slot_id=timeslot.slot_id,
        day=timeslot.day,
        period_number=timeslot.period_number,
    )


@router.post("", response_model=TimeSlotRead, status_code=status.HTTP_201_CREATED)
def create_timeslot(payload: TimeSlotCreate, db: Session = Depends(get_db)) -> TimeSlotRead:
    data = _dump_payload(payload)
    timeslot = TimeSlot(**data)
    db.add(timeslot)
    db.commit()
    db.refresh(timeslot)
    return TimeSlotRead(
        slot_id=timeslot.slot_id,
        day=timeslot.day,
        period_number=timeslot.period_number,
    )


@router.put("/{slot_id}", response_model=TimeSlotRead)
def update_timeslot(
    slot_id: int, payload: TimeSlotUpdate, db: Session = Depends(get_db)
) -> TimeSlotRead:
    timeslot = db.query(TimeSlot).filter(TimeSlot.slot_id == slot_id).first()
    if not timeslot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="TimeSlot not found",
        )

    data = _dump_payload(payload)
    for field, value in data.items():
        setattr(timeslot, field, value)

    db.add(timeslot)
    db.commit()
    db.refresh(timeslot)
    return TimeSlotRead(
        slot_id=timeslot.slot_id,
        day=timeslot.day,
        period_number=timeslot.period_number,
    )


@router.delete("/{slot_id}", response_model=TimeSlotRead)
def delete_timeslot(slot_id: int, db: Session = Depends(get_db)) -> TimeSlotRead:
    timeslot = db.query(TimeSlot).filter(TimeSlot.slot_id == slot_id).first()
    if not timeslot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="TimeSlot not found",
        )

    deleted = TimeSlotRead(
        slot_id=timeslot.slot_id,
        day=timeslot.day,
        period_number=timeslot.period_number,
    )

    # Clear timetable, availability, and session rows that reference this slot
    from app.models.models import Timetable, TeacherAvailability, TeacherDateUnavailability
    from app.models.semester import ScheduledSession
    db.query(Timetable).filter(Timetable.slot_id == slot_id).delete(synchronize_session=False)
    db.query(TeacherAvailability).filter(TeacherAvailability.slot_id == slot_id).delete(synchronize_session=False)
    db.query(TeacherDateUnavailability).filter(TeacherDateUnavailability.slot_id == slot_id).delete(synchronize_session=False)
    db.query(ScheduledSession).filter(ScheduledSession.slot_id == slot_id).update(
        {ScheduledSession.slot_id: None}, synchronize_session=False
    )

    db.delete(timeslot)
    db.commit()
    return deleted


class TimeSlotBatchCreate(TimeSlotCreate.__base__ if hasattr(TimeSlotCreate, '__base__') else object):
    pass

from pydantic import BaseModel

class TimeSlotBatchRequest(BaseModel):
    days: List[str]
    periods_per_day: int


@router.post("/batch", response_model=List[TimeSlotRead], status_code=status.HTTP_201_CREATED)
def batch_create_timeslots(payload: TimeSlotBatchRequest, db: Session = Depends(get_db)) -> List[TimeSlotRead]:
    from app.models.models import Timetable, TeacherAvailability, TeacherDateUnavailability
    from app.models.semester import ScheduledSession

    desired_keys = [
        (day, p)
        for day in payload.days
        for p in range(1, int(payload.periods_per_day) + 1)
    ]
    desired_set = set(desired_keys)

    existing_slots = db.query(TimeSlot).all()
    existing_by_key = {(s.day, s.period_number): s for s in existing_slots}
    obsolete_ids = [s.slot_id for s in existing_slots if (s.day, s.period_number) not in desired_set]

    # Clean up dependent records only for obsolete slots being removed
    if obsolete_ids:
        db.query(Timetable).filter(Timetable.slot_id.in_(obsolete_ids)).delete(synchronize_session=False)
        db.query(TeacherAvailability).filter(TeacherAvailability.slot_id.in_(obsolete_ids)).delete(synchronize_session=False)
        db.query(TeacherDateUnavailability).filter(TeacherDateUnavailability.slot_id.in_(obsolete_ids)).delete(synchronize_session=False)
        db.query(ScheduledSession).filter(ScheduledSession.slot_id.in_(obsolete_ids)).update(
            {ScheduledSession.slot_id: None}, synchronize_session=False
        )
        db.query(TimeSlot).filter(TimeSlot.slot_id.in_(obsolete_ids)).delete(synchronize_session=False)

    created_slots = []
    for key in desired_keys:
        if key not in existing_by_key:
            slot = TimeSlot(day=key[0], period_number=key[1])
            db.add(slot)
            created_slots.append(slot)
            existing_by_key[key] = slot

    db.commit()
    for s in created_slots:
        db.refresh(s)

    return [
        TimeSlotRead(slot_id=existing_by_key[key].slot_id, day=key[0], period_number=key[1])
        for key in desired_keys
    ]
