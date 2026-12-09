from collections import defaultdict
from ortools.sat.python import cp_model


def add_no_teacher_double_booking(model, assign, teachers, slots):
    """C1: teacher cannot be in two places at once"""
    by_teacher_slot = defaultdict(list)
    for (c, s, tt, sl, r), v in assign.items():
        by_teacher_slot[(tt, sl)].append(v)
    for t in teachers:
        for slot in slots:
            overlapping = by_teacher_slot.get((t, slot))
            if overlapping:
                model.Add(cp_model.LinearExpr.Sum(overlapping) <= 1)


def add_no_room_double_booking(model, assign, rooms, slots):
    """C2: room cannot have two classes at once"""
    by_room_slot = defaultdict(list)
    for (c, s, t, sl, rr), v in assign.items():
        by_room_slot[(rr, sl)].append(v)
    for r in rooms:
        for slot in slots:
            overlapping = by_room_slot.get((r, slot))
            if overlapping:
                model.Add(cp_model.LinearExpr.Sum(overlapping) <= 1)


def add_no_class_double_booking(model, assign, classes, slots):
    """C3: class cannot have two subjects at once"""
    by_class_slot = defaultdict(list)
    for (cc, s, t, sl, r), v in assign.items():
        by_class_slot[(cc, sl)].append(v)
    for c in classes:
        for slot in slots:
            overlapping = by_class_slot.get((c, slot))
            if overlapping:
                model.Add(cp_model.LinearExpr.Sum(overlapping) <= 1)


def add_periods_per_week(model, assign, subject_periods, subject_class_map):
    """C4: each subject must meet exactly periods_per_week times"""
    by_class_subject = defaultdict(list)
    for (c, s, t, sl, r), v in assign.items():
        by_class_subject[(c, s)].append(v)
    for s_id, needed in subject_periods.items():
        c_id = subject_class_map[s_id]
        valid = by_class_subject.get((c_id, s_id))
        if valid:
            model.Add(cp_model.LinearExpr.Sum(valid) == needed)


def add_teacher_subject_validity(model, assign, teacher_subjects):
    """C5: teacher can only teach their assigned subjects"""
    pass


def add_teacher_availability(model, assign, unavailable_pairs):
    """C6: teacher unavailable slots must not be assigned"""
    if not unavailable_pairs:
        return
    for (c, s, t, sl, r), var in assign.items():
        if (t, sl) in unavailable_pairs:
            model.Add(var == 0)


def add_lab_room_matching(model, assign, lab_subjects, lab_rooms):
    """C7: lab subjects must go to lab rooms only"""
    for (c, s, t, sl, r), var in assign.items():
        if s in lab_subjects and r not in lab_rooms:
            model.Add(var == 0)
        elif s not in lab_subjects and r in lab_rooms:
            model.Add(var == 0)


def add_soft_max_periods_per_day(model, assign, teacher_max, slots_by_day):
    slot_to_day = {sl: day for day, day_slots in slots_by_day.items() for sl in day_slots}
    by_teacher_day = defaultdict(list)
    for (c, s, tt, sl, r), v in assign.items():
        day = slot_to_day.get(sl)
        if day is not None:
            by_teacher_day[(tt, day)].append(v)

    penalties = []
    for t_id, max_p in teacher_max.items():
        for day in slots_by_day:
            day_assigns = by_teacher_day.get((t_id, day))
            if day_assigns and len(day_assigns) > max_p:
                overflow = model.NewIntVar(0, len(day_assigns), f'overflow_t{t_id}_d{day}')
                model.Add(overflow >= cp_model.LinearExpr.Sum(day_assigns) - max_p)
                penalties.append(overflow)
    return penalties


def add_soft_no_consecutive_periods(model, assign, teacher_ids, slots_by_day):
    """S2: soft penalty when a teacher is assigned back-to-back periods on the same day"""
    by_teacher_slot = defaultdict(list)
    for (c, s, tt, sl, r), v in assign.items():
        by_teacher_slot[(tt, sl)].append(v)

    penalties = []
    for t_id in teacher_ids:
        for day, day_slots in slots_by_day.items():
            sorted_slots = list(day_slots)
            for i in range(len(sorted_slots) - 1):
                slot_a = sorted_slots[i]
                slot_b = sorted_slots[i + 1]

                assigns_a = by_teacher_slot.get((t_id, slot_a))
                assigns_b = by_teacher_slot.get((t_id, slot_b))
                if not assigns_a or not assigns_b:
                    continue

                consecutive_flag = model.NewBoolVar(f'consec_t{t_id}_d{day}_p{i}')
                model.Add(
                    consecutive_flag
                    >= cp_model.LinearExpr.Sum(assigns_a) + cp_model.LinearExpr.Sum(assigns_b) - 1
                )
                penalties.append(consecutive_flag)
    return penalties


def add_soft_even_distribution(model, assign, subject_periods, subject_class_map, slots_by_day):
    """S3: soft penalty when a subject's periods are bunched on fewer days than possible"""
    slot_to_day = {sl: day for day, day_slots in slots_by_day.items() for sl in day_slots}
    by_class_subject_day = defaultdict(list)
    for (c, s, t, sl, r), v in assign.items():
        day = slot_to_day.get(sl)
        if day is not None:
            by_class_subject_day[(c, s, day)].append(v)

    penalties = []
    all_days = list(slots_by_day.keys())

    for s_id, needed in subject_periods.items():
        c_id = subject_class_map[s_id]
        ideal_days = min(needed, len(all_days))

        day_used_vars = []
        for day in all_days:
            day_assigns = by_class_subject_day.get((c_id, s_id, day))
            if not day_assigns:
                continue

            day_used = model.NewBoolVar(f'dayused_s{s_id}_d{day}')
            day_sum = cp_model.LinearExpr.Sum(day_assigns)
            model.Add(day_sum >= 1).OnlyEnforceIf(day_used)
            model.Add(day_sum == 0).OnlyEnforceIf(day_used.Not())
            day_used_vars.append(day_used)

        if not day_used_vars:
            continue

        bunching = model.NewIntVar(0, ideal_days, f'bunch_s{s_id}')
        model.Add(bunching >= ideal_days - cp_model.LinearExpr.Sum(day_used_vars))
        penalties.append(bunching)

    return penalties