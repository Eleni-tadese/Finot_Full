"""
The mobile app's requests, sent to the server exactly as the app builds them.

Why this file exists: the website sends several forms as "multipart" (a web form). The app sends the same
things as JSON whenever no file travels with them, and sometimes with a number written as text ("5").
These tests prove the server accepts the app's shape, so a screen is not found broken only on a phone.
Each test names the app screen it stands for (mobile/src/app/...).
"""
import io
from datetime import timezone as dt_timezone

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from analytics.test_console import BASE, client_for, make_user
from core.models import Role
from course.models import Course
from questionanswer.models import Answer, Question
from resources.models import Material
from service.models import Event, ServiceGroup, ServiceGroupMembership


def png(name="pic.png"):
    """A real (tiny) picture: the server checks that an uploaded image is an image."""
    data = io.BytesIO()
    Image.new("RGB", (2, 2), "white").save(data, "PNG")
    return SimpleUploadedFile(name, data.getvalue(), content_type="image/png")


@pytest.mark.django_db
class TestEventForm:
    """manage/event-form.tsx"""

    BODY = {
        "title": "Fellowship day",
        "description": "Bring your badge.",
        "start_date": "2026-12-30T14:30",  # no zone: an Ethiopian clock time
        "end_date": "2026-12-30T16:00",
        "place_name": None,
        "place_url": None,
        "audience_years": [1, 2],
        "audience_gender": "",
        "audience_departments": [],
    }

    def test_json_without_a_picture_and_the_time_is_ethiopian(self):
        manager = make_user("ev@x.test", Role.EVENT_MANAGER)
        me = client_for(manager)
        res = me.post("/api/service/events/", self.BODY, format="json")
        assert res.status_code == 201, res.content
        event = Event.objects.get(pk=res.json()["id"])
        # 14:30 in Ethiopia (UTC+3) is 11:30 UTC
        utc = event.start_date.astimezone(dt_timezone.utc)
        assert (utc.hour, utc.minute) == (11, 30)
        assert event.created_by == manager and event.service_group is None
        assert event.audience_years == [1, 2]

        # edit: the same shape with PATCH
        changed = me.patch(f"/api/service/events/{event.id}/", {**self.BODY, "title": "New title", "place_name": "Hall"}, format="json")
        assert changed.status_code == 200, changed.content
        event.refresh_from_db()
        assert event.title == "New title" and event.place_name == "Hall"

    def test_web_form_with_a_picture_and_lists_as_json_text(self, settings, tmp_path):
        settings.MEDIA_ROOT = str(tmp_path)  # the uploaded test picture goes to a throw-away folder, not into the project
        me = client_for(make_user("ev2@x.test", Role.EVENT_MANAGER))
        fields = {
            "title": "With a picture",
            "description": "x",
            "start_date": "2026-12-30T09:00",
            "end_date": "2026-12-30T11:00",
            "audience_years": "[3]",
            "audience_gender": "F",
            "audience_departments": "[]",
            "photo": png(),
        }
        res = me.post("/api/service/events/", fields, format="multipart")
        assert res.status_code == 201, res.content
        event = Event.objects.get(pk=res.json()["id"])
        assert event.audience_years == [3] and event.audience_gender == "F" and event.photo

    def test_a_group_event_by_the_groups_admin_with_the_group_as_a_number(self):
        admin = make_user("sa@x.test", Role.SERVICE_ADMIN)
        group = ServiceGroup.objects.create(name="Choir", admin=admin)
        res = client_for(admin).post("/api/service/events/", {**self.BODY, "service_group": group.id}, format="json")
        assert res.status_code == 201, res.content
        assert Event.objects.get(pk=res.json()["id"]).service_group == group


@pytest.mark.django_db
class TestMaterials:
    """manage/materials.tsx: a link, or an edit without a new file, is JSON; ids travel as text"""

    def test_course_link_then_edit_then_delete(self):
        boss = client_for(make_user("boss@x.test", Role.SUPER_ADMIN))
        course = Course.objects.create(title="Doctrine", batch_year=1)
        body = {"title": "Reading", "description": "", "material_type": "COURSE", "course": str(course.id), "url": "https://example.com/a"}
        res = boss.post("/api/resources/materials/", body, format="json")
        assert res.status_code == 201, res.content
        mid = res.json()["id"]
        edited = boss.patch(f"/api/resources/materials/{mid}/", {"title": "Reading list", "description": "week 1"}, format="json")
        assert edited.status_code == 200, edited.content
        assert Material.objects.get(pk=mid).title == "Reading list"
        listed = boss.get(f"/api/resources/materials/?type=COURSE&course={course.id}").json()
        rows = listed if isinstance(listed, list) else listed["results"]
        assert [r["id"] for r in rows] == [mid]
        assert boss.delete(f"/api/resources/materials/{mid}/").status_code == 204

    def test_group_link_with_the_group_id_as_text(self):
        admin = make_user("sa2@x.test", Role.SERVICE_ADMIN)
        group = ServiceGroup.objects.create(name="Media", admin=admin)
        body = {"title": "Guide", "description": "", "material_type": "SERVICE", "service_group": str(group.id), "url": "https://example.com/g"}
        res = client_for(admin).post("/api/resources/materials/", body, format="json")
        assert res.status_code == 201, res.content
        assert Material.objects.get(pk=res.json()["id"]).service_group == group


@pytest.mark.django_db
class TestGroupForms:
    """manage/group-info.tsx: the Service Admin's form, and the Super Admin's (?admin=1)"""

    TEXTS = {"summary": "We sing.", "description": "", "activities": "", "requirements": "", "commitment": "", "contact_info": "", "video_url": ""}

    def test_the_groups_admin_saves_the_information_as_json(self):
        admin = make_user("sa3@x.test", Role.SERVICE_ADMIN)
        group = ServiceGroup.objects.create(name="Choir", admin=admin)
        me = client_for(admin)
        raw = me.get(f"/api/service/groups/{group.id}/?raw=1")
        assert raw.status_code == 200 and raw.json()["name"] == "Choir"
        res = me.patch(f"/api/service/groups/{group.id}/", self.TEXTS, format="json")
        assert res.status_code == 200, res.content
        group.refresh_from_db()
        assert group.summary == "We sing."

    def test_the_super_admin_creates_renames_and_names_the_admin(self):
        boss = client_for(make_user("boss2@x.test", Role.SUPER_ADMIN))
        made = boss.post(BASE + "service-groups/", {**self.TEXTS, "name": "Ushers"}, format="json")
        assert made.status_code == 201, made.content
        group = ServiceGroup.objects.get(name="Ushers")
        member = make_user("mem@x.test")
        ServiceGroupMembership.objects.create(student=member, service_group=group)
        # the app sends the admin's id as TEXT, and "" for "no admin"
        named = boss.patch(BASE + f"service-groups/{group.id}/", {**self.TEXTS, "name": "Ushers 2", "admin_id": str(member.id)}, format="json")
        assert named.status_code == 200, named.content
        group.refresh_from_db()
        assert group.name == "Ushers 2" and group.admin == member
        cleared = boss.patch(BASE + f"service-groups/{group.id}/", {**self.TEXTS, "name": "Ushers 2", "admin_id": ""}, format="json")
        assert cleared.status_code == 200, cleared.content
        group.refresh_from_db()
        assert group.admin is None


@pytest.mark.django_db
class TestQuestions:
    """me/ask.tsx, me/questions.tsx, manage/questions.tsx"""

    def test_a_question_sent_without_a_user_field_belongs_to_the_asker(self):
        student = make_user("ask@x.test")
        body = {"display_name": "Anonymous", "category": "Academic", "question_body": "How?", "visibility": "PUBLIC", "anonymous": True, "email_on_answer": True}
        res = client_for(student).post("/api/qa/questions/", body, format="json")
        assert res.status_code == 201, res.content
        question = Question.objects.get(pk=res.json()["id"])
        assert question.user == student  # so it shows under "Asked by me"
        mine = client_for(student).get("/api/qa/questions/my-contributions/").json()
        assert [q["id"] for q in mine["questions"]] == [str(question.id)]

    def test_the_writer_edits_their_own_answer_and_a_moderator_rejects_a_question(self):
        moderator = make_user("mod@x.test", Role.QA_MODERATOR)
        question = Question.objects.create(display_name="A", category="Other", question_body="Q?", visibility="PUBLIC", is_approved=True)
        sent = client_for(moderator).post("/api/qa/answers/", {"question": str(question.id), "display_name": "Mod", "answer_body": "First"}, format="json")
        assert sent.status_code == 201, sent.content
        answer_id = sent.json()["id"]
        edited = client_for(moderator).patch(f"/api/qa/answers/{answer_id}/", {"answer_body": "Better"}, format="json")
        assert edited.status_code == 200, edited.content
        assert Answer.objects.get(pk=answer_id).answer_body == "Better"
        assert client_for(moderator).delete(f"/api/qa/questions/{question.id}/").status_code == 204
