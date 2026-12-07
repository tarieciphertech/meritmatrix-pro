"""Compact, school-scoped dashboard aggregates.

This endpoint returns counts only; it never serializes full student, guardian,
staff, or enrollment records. Counts follow the same visibility rules as the
corresponding list endpoints.
"""
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.assignment_access import (
    assigned_student_ids,
    deny_linked_staff_management,
    require_staff_school_scope,
)
from app.auth.dependencies import (
    SYSTEM_ADMIN_PERMISSION,
    _permission_names,
    _school_position_permission_names,
    get_current_active_user,
)
from app.database import get_db
from app.models.enrollment import Enrollment
from app.models.guardian import Guardian
from app.models.staff import Staff
from app.models.student import Student
from app.models.user import User
from app.services.user_school_service import UserSchoolService
from app.utils.errors import ForbiddenError

router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"])


@router.get("/summary")
def dashboard_summary(
    request: Request,
    school_id: uuid.UUID = Query(..., description="Selected school ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict[str, Optional[int]]:
    """Return permitted dashboard counts for exactly one school."""
    permissions = _permission_names(current_user)
    is_system_admin = SYSTEM_ADMIN_PERMISSION in permissions

    # Match the tenant boundary enforced by the existing school-scoped APIs.
    require_staff_school_scope(db, current_user, school_id)
    if not is_system_admin and not UserSchoolService(db).is_user_member_of_school(
        current_user.id, school_id
    ):
        raise ForbiddenError(
            "You do not have access to this school.",
            code="SCHOOL_ACCESS_DENIED",
        )

    school_permissions = (
        set()
        if is_system_admin
        else _school_position_permission_names(db, current_user, request)
    )

    def can_read(permission: str) -> bool:
        return is_system_admin or permission in permissions or permission in school_permissions

    # Reuse the same assignment scope as the student/enrollment list endpoints.
    allowed_student_ids = assigned_student_ids(db, current_user, school_id)

    student_count: Optional[int] = None
    if can_read("students.read"):
        student_query = db.query(func.count(Student.id)).filter(
            Student.school_id == school_id
        )
        if allowed_student_ids is not None:
            student_query = student_query.filter(Student.id.in_(allowed_student_ids))
        student_count = int(student_query.scalar() or 0)

    enrollment_count: Optional[int] = None
    if can_read("enrollments.read"):
        enrollment_query = (
            db.query(func.count(Enrollment.id))
            .join(Student, Student.id == Enrollment.student_id)
            .filter(Student.school_id == school_id)
        )
        if allowed_student_ids is not None:
            enrollment_query = enrollment_query.filter(
                Enrollment.student_id.in_(allowed_student_ids)
            )
        enrollment_count = int(enrollment_query.scalar() or 0)

    guardian_count: Optional[int] = None
    if can_read("guardians.read"):
        # Guardian and staff directory endpoints also reject linked staff
        # accounts that do not hold an active school position.
        try:
            deny_linked_staff_management(
                db, current_user, "access guardian administration records"
            )
        except ForbiddenError:
            pass
        else:
            guardian_count = int(
                db.query(func.count(Guardian.id))
                .filter(Guardian.school_id == school_id)
                .scalar()
                or 0
            )

    staff_count: Optional[int] = None
    if can_read("staff.read"):
        try:
            deny_linked_staff_management(
                db, current_user, "view the school staff directory"
            )
        except ForbiddenError:
            pass
        else:
            staff_count = int(
                db.query(func.count(Staff.id))
                .filter(Staff.school_id == school_id)
                .scalar()
                or 0
            )

    return {
        "students": student_count,
        "guardians": guardian_count,
        "staff": staff_count,
        "enrollments": enrollment_count,
    }
