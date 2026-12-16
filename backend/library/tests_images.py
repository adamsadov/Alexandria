"""Picture uploads: the shared helper (library/images.py), both upload endpoints and reencode_pictures."""
import io
import shutil
import tempfile
from io import StringIO

from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APITestCase

from library.images import CLUB_PICTURE, PROFILE_PICTURE, Crop, PictureProblem, open_upload, process
from library.models import BookClub, ClubMember, User

PROFILE_URL = "/api/auth/user/profile/update-picture/"


def picture(size=(400, 300), fmt="JPEG", color=(180, 40, 40), name=None, exif=None, **save):
    """An image file in memory; ``exif`` is a PIL Exif to embed."""
    out = io.BytesIO()
    image = Image.new("RGB", size, color)
    if exif is not None:
        save["exif"] = exif
    image.save(out, format=fmt, **save)
    ext = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "GIF": "gif"}[fmt]
    return SimpleUploadedFile(name or f"photo.{ext}", out.getvalue(), content_type=f"image/{ext.replace('jpg', 'jpeg')}")


def halves(size=(400, 200)):
    """Left half red, right half blue."""
    out = io.BytesIO()
    image = Image.new("RGB", size, (220, 20, 20))
    image.paste((20, 20, 220), (size[0] // 2, 0, size[0], size[1]))
    image.save(out, format="PNG")
    return SimpleUploadedFile("halves.png", out.getvalue(), content_type="image/png")


def stored(url):
    """Open a stored picture by its URL."""
    return Image.open(default_storage.open(url.removeprefix("/media/")))


class TempMedia:
    """Keep every test's files in a throwaway MEDIA_ROOT."""

    def setUp(self):
        super().setUp()
        self.media = tempfile.mkdtemp()
        self.override = override_settings(MEDIA_ROOT=self.media)
        self.override.enable()

    def tearDown(self):
        self.override.disable()
        shutil.rmtree(self.media, ignore_errors=True)
        super().tearDown()


class PictureHelperTests(TempMedia, TestCase):
    def test_a_sideways_phone_photo_is_turned_upright(self):
        exif = Image.Exif()
        exif[0x0112] = 6  # "rotate 90° clockwise to view"
        image = open_upload(picture(size=(400, 200), exif=exif))
        self.assertEqual(image.size, (200, 400))

    def test_the_crop_box_is_applied(self):
        # crop the right (blue) half only
        image = process(open_upload(halves()), CLUB_PICTURE, Crop(x=200, y=0, width=200, height=112.5))
        r, g, b = image.convert("RGB").getpixel((image.width // 2, image.height // 2))
        self.assertGreater(b, 150)
        self.assertLess(r, 80)

    def test_a_crop_box_past_the_edges_is_clamped(self):
        image = process(open_upload(halves()), PROFILE_PICTURE, Crop(x=-50, y=-50, width=9000, height=9000))
        self.assertEqual(image.size, (400, 200))

    def test_without_a_crop_it_is_cut_to_shape_around_the_middle(self):
        avatar = process(open_upload(picture(size=(900, 300))), PROFILE_PICTURE)
        self.assertEqual(avatar.size, (300, 300))
        banner = process(open_upload(picture(size=(3200, 3200))), CLUB_PICTURE)
        self.assertEqual(banner.size, (1600, 900))

    def test_crop_fields_must_be_numbers(self):
        self.assertIsNone(Crop.from_data({}))
        with self.assertRaises(PictureProblem):
            Crop.from_data({"crop_x": "a", "crop_y": "0", "crop_width": "10", "crop_height": "10"})
        with self.assertRaises(PictureProblem):
            Crop.from_data({"crop_x": "0", "crop_y": "0", "crop_width": "0", "crop_height": "10"})


class ProfilePictureUploadTests(TempMedia, APITestCase):
    def setUp(self):
        super().setUp()
        self.user = User.objects.create_user(username="hypatia", password="pw")
        self.client.force_authenticate(self.user)

    def upload(self, file, **crop):
        return self.client.post(PROFILE_URL, {"profilePicture": file, **crop}, format="multipart")

    def test_saved_as_a_square_webp_with_no_exif_and_a_uuid_name(self):
        exif = Image.Exif()
        exif[0x010F] = "PhoneMaker"  # camera make
        exif[0x0112] = 1
        response = self.upload(picture(size=(1200, 800), exif=exif, name="my holiday.jpg"))
        self.assertEqual(response.status_code, 200, response.data)
        url = response.data["profile_pic_url"]
        self.assertRegex(url, rf"^/media/profile_pics/{self.user.id}_[0-9a-f]{{32}}\.webp$")
        self.assertNotIn("holiday", url)
        image = stored(url)
        self.assertEqual(image.format, "WEBP")
        self.assertEqual(image.size, (512, 512))
        self.assertFalse(image.getexif())
        self.assertNotIn("exif", image.info)
        self.user.refresh_from_db()
        self.assertEqual(self.user.profile_pic, url)

    def test_the_crop_box_is_used(self):
        response = self.upload(halves(), crop_x="200", crop_y="0", crop_width="200", crop_height="200")
        self.assertEqual(response.status_code, 200, response.data)
        r, g, b = stored(response.data["profile_pic_url"]).convert("RGB").getpixel((100, 100))
        self.assertGreater(b, 150)
        self.assertLess(r, 80)

    def test_the_old_picture_is_deleted(self):
        first = self.upload(picture()).data["profile_pic_url"]
        second = self.upload(picture(color=(0, 90, 0))).data["profile_pic_url"]
        self.assertNotEqual(first, second)
        self.assertFalse(default_storage.exists(first.removeprefix("/media/")))
        self.assertTrue(default_storage.exists(second.removeprefix("/media/")))

    def test_a_picture_elsewhere_is_never_deleted(self):
        outside = default_storage.save("club_images/keep.webp", io.BytesIO(b"x"))
        self.user.profile_pic = f"/media/profile_pics/../{outside}"
        self.user.save()
        self.assertEqual(self.upload(picture()).status_code, 200)
        self.assertTrue(default_storage.exists(outside))

    def test_a_wrong_type_is_refused(self):
        text = SimpleUploadedFile("notes.txt", b"just some words " * 200, content_type="text/plain")
        response = self.upload(text)
        self.assertEqual(response.status_code, 400)
        self.assertIn("isn't a picture", response.data["message"])

    def test_a_fake_image_is_refused(self):
        fake = SimpleUploadedFile("photo.jpg", b"\xff\xd8\xff" + b"not really a jpeg" * 300, content_type="image/jpeg")
        response = self.upload(fake)
        self.assertEqual(response.status_code, 400)
        self.assertIn("isn't a picture", response.data["message"])

    def test_a_huge_image_is_refused(self):
        response = self.upload(picture(size=(7000, 6000), fmt="PNG"))
        self.assertEqual(response.status_code, 400)
        self.assertIn("too large", response.data["message"])

    def test_a_file_over_5_mb_is_refused(self):
        big = SimpleUploadedFile("big.jpg", b"\0" * (5 * 1024 * 1024 + 1), content_type="image/jpeg")
        response = self.upload(big)
        self.assertEqual(response.status_code, 400)
        self.assertIn("5 MB", response.data["message"])

    def test_nothing_sent(self):
        response = self.client.post(PROFILE_URL, {}, format="multipart")
        self.assertEqual(response.status_code, 400)


class ClubPictureUploadTests(TempMedia, APITestCase):
    def setUp(self):
        super().setUp()
        self.owner = User.objects.create_user(username="owner", password="pw")
        self.member = User.objects.create_user(username="member", password="pw")
        self.club = BookClub.objects.create(name="The Night Owls", club_desc="", is_private=False)
        ClubMember.objects.create(club=self.club, user=self.owner, is_admin=True)
        ClubMember.objects.create(club=self.club, user=self.member, is_admin=False)
        self.url = f"/api/bookclubs/clubs/{self.club.id}/update-image/"

    def test_saved_as_a_16_by_9_webp_with_a_uuid_name(self):
        self.client.force_authenticate(self.owner)
        response = self.client.post(self.url, {"club_image": picture(size=(2400, 2400), name="b&n.jpg")},
                                    format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        url = response.data["club_image_url"]
        self.assertRegex(url, rf"^/media/club_images/{self.club.id}_[0-9a-f]{{32}}\.webp$")
        image = stored(url)
        self.assertEqual((image.format, image.size), ("WEBP", (1600, 900)))

    def test_a_crop_box_and_the_old_file_deleted(self):
        self.client.force_authenticate(self.owner)
        first = self.client.post(self.url, {"club_image": picture()}, format="multipart").data["club_image_url"]
        response = self.client.post(self.url, {"club_image": halves(), "crop_x": 0, "crop_y": 0,
                                               "crop_width": 200, "crop_height": 112.5}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        r, g, b = stored(response.data["club_image_url"]).convert("RGB").getpixel((100, 50))
        self.assertGreater(r, 150)
        self.assertFalse(default_storage.exists(first.removeprefix("/media/")))

    def test_a_fake_image_is_refused(self):
        self.client.force_authenticate(self.owner)
        fake = SimpleUploadedFile("cover.png", b"\x89PNG" + b"garbage" * 400, content_type="image/png")
        response = self.client.post(self.url, {"club_image": fake}, format="multipart")
        self.assertEqual(response.status_code, 400)
        self.assertIn("isn't a picture", response.data["error"])

    def test_only_admins_can_change_it(self):
        self.client.force_authenticate(self.member)
        response = self.client.post(self.url, {"club_image": picture()}, format="multipart")
        self.assertEqual(response.status_code, 403)


class ReencodePicturesTests(TempMedia, TestCase):
    def test_dry_run_changes_nothing_then_apply_re_encodes(self):
        old = default_storage.save("profile_pics/7_holiday.png", picture(size=(800, 600), fmt="PNG"))
        user = User.objects.create_user(username="old", password="pw", profile_pic=f"/media/{old}")
        club = BookClub.objects.create(name="Elsewhere", club_desc="", club_image="https://example.com/c.jpg")

        out = StringIO()
        call_command("reencode_pictures", stdout=out)
        user.refresh_from_db()
        self.assertEqual(user.profile_pic, f"/media/{old}")
        self.assertIn("Would re-encode 1", out.getvalue())

        call_command("reencode_pictures", "--apply", stdout=StringIO())
        user.refresh_from_db()
        club.refresh_from_db()
        self.assertRegex(user.profile_pic, rf"^/media/profile_pics/{user.id}_[0-9a-f]{{32}}\.webp$")
        self.assertEqual(stored(user.profile_pic).size, (512, 512))
        self.assertFalse(default_storage.exists(old))
        self.assertEqual(club.club_image, "https://example.com/c.jpg")

        out = StringIO()
        call_command("reencode_pictures", stdout=out)
        self.assertIn("Would re-encode 0", out.getvalue())
