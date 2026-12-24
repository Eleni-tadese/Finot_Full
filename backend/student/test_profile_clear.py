"""
A student can REMOVE a value from their own profile (website Edit profile, mobile Edit profile).

The website sends the form as "multipart" (a web form), the app as JSON. In both, an emptied box must arrive
as "empty" and be saved as empty: a text becomes "", a number (dorm block, room) becomes nothing.
"""
import pytest

from student.models import StudentProfile

URL = "/api/student/profiles/me/"


@pytest.mark.django_db
class TestClearProfileValues:
    def student(self):
        from analytics.test_console import client_for, make_user

        user = make_user("clear@x.test", batch=2)
        StudentProfile.objects.filter(user=user).update(
            telegram_username="@old", home_address="Bole", dorm_block=3, dorm_room=214, confession_father="Abba"
        )
        return user, client_for(user)

    def test_a_web_form_with_empty_boxes_clears_them(self):
        user, me = self.student()
        res = me.patch(URL, {"telegram_username": "", "home_address": "", "dorm_block": "", "dorm_room": ""}, format="multipart")
        assert res.status_code == 200, res.content
        profile = StudentProfile.objects.get(user=user)
        assert not profile.telegram_username and not profile.home_address
        assert profile.dorm_block is None and profile.dorm_room is None
        assert profile.confession_father == "Abba"  # a box that was not sent stays as it was

    def test_json_with_empty_text_and_null_numbers_clears_them(self):
        user, me = self.student()
        res = me.patch(URL, {"telegram_username": "", "confession_father": "", "dorm_block": None, "dorm_room": None}, format="json")
        assert res.status_code == 200, res.content
        profile = StudentProfile.objects.get(user=user)
        assert not profile.telegram_username and not profile.confession_father
        assert profile.dorm_block is None and profile.dorm_room is None
        assert profile.home_address == "Bole"
