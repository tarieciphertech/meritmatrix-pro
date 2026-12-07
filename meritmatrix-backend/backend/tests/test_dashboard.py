"""Tests for the compact school dashboard summary endpoint."""
from datetime import date

from app.models.academic_year import AcademicYear
from app.models.clazz import Class
from app.models.enrollment import Enrollment, EnrollmentStatus
from app.models.guardian import Guardian
from app.models.school import School
from app.models.staff import Staff
from app.models.student import Student


def test_dashboard_summary_counts_records_for_selected_school(
    client, make_user, auth_headers, seeded_rbac, db_session
):
    school = School(name="Summary School", code="SUM001", city="City", country="Country")
    other_school = School(name="Other School", code="SUM002", city="City", country="Country")
    db_session.add_all([school, other_school])
    db_session.flush()

    student = Student(
        school_id=school.id, student_number="SUM-STU-001",
        first_name="A", last_name="Student", status="active",
    )
    guardian = Guardian(
        school_id=school.id, first_name="A", last_name="Guardian", phone="123456789",
    )
    staff = Staff(
        school_id=school.id, staff_number="SUM-STAFF-001",
        first_name="A", last_name="Staff", employment_status="active",
    )
    year = AcademicYear(
        school_id=school.id, name="2026",
        start_date=date(2026, 1, 1), end_date=date(2026, 12, 31),
        is_current=True,
    )
    clazz = Class(school_id=school.id, name="Form 1", code="SUM-F1", level=1)
    other_student = Student(
        school_id=other_school.id, student_number="OTHER-001",
        first_name="Other", last_name="Student", status="active",
    )
    db_session.add_all([student, guardian, staff, year, clazz, other_student])
    db_session.flush()
    db_session.add(
        Enrollment(
            student_id=student.id, academic_year_id=year.id, class_id=clazz.id,
            enrollment_date=date(2026, 1, 5), status=EnrollmentStatus.ACTIVE,
        )
    )
    db_session.commit()

    make_user(email="summary-admin@example.com", password="StrongPass123", role_name="SUPER_ADMIN")
    headers = auth_headers("summary-admin@example.com", "StrongPass123")
    response = client.get(
        f"/api/v1/dashboard/summary?school_id={school.id}", headers=headers
    )

    assert response.status_code == 200, response.text
    assert response.json() == {
        "students": 1,
        "guardians": 1,
        "staff": 1,
        "enrollments": 1,
    }


def test_dashboard_summary_requires_authentication(client):
    response = client.get(
        "/api/v1/dashboard/summary?school_id=00000000-0000-0000-0000-000000000000"
    )
    assert response.status_code == 401
