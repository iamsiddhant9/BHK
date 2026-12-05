from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel, UUIDTimeStampedModel


class UserManager(BaseUserManager):
    """Custom manager for email-based user authentication."""

    def create_user(self, email: str, password: str | None = None, **extra_fields):
        if not email:
            raise ValueError("Users must have an email address.")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, password: str, **extra_fields):
        extra_fields.setdefault("role", User.Role.ADMIN)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")
        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin, UUIDTimeStampedModel):
    """Core authenticated user with role-based permissions and OTP readiness."""

    class Role(models.TextChoices):
        SEEKER = "seeker", "Flat Seeker"
        OWNER = "owner", "Property Owner"
        ADMIN = "admin", "Administrator"

    email = models.EmailField(unique=True, db_index=True)
    phone_number = models.CharField(max_length=20, unique=True, null=True, blank=True, db_index=True)
    phone_verified = models.BooleanField(default=False)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.SEEKER, db_index=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.email} ({self.role})"


class AuthOTP(UUIDTimeStampedModel):
    """OTP verification challenge record (foundation for future SMS/email OTP login)."""

    class Purpose(models.TextChoices):
        LOGIN = "login", "Login"
        PHONE_VERIFY = "phone_verify", "Phone Verification"
        PASSWORD_RESET = "password_reset", "Password Reset"

    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True, related_name="otps")
    target = models.CharField(max_length=255, db_index=True)
    code_hash = models.CharField(max_length=128)
    purpose = models.CharField(max_length=24, choices=Purpose.choices, default=Purpose.LOGIN)
    expires_at = models.DateTimeField()
    consumed_at = models.DateTimeField(null=True, blank=True)
    attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        indexes = [models.Index(fields=["target", "purpose", "expires_at"])]


class UserProfile(TimeStampedModel):
    """Public/semi-private seeker or owner profile details."""

    class Occupation(models.TextChoices):
        STUDENT = "student", "Student"
        WORKING_PROFESSIONAL = "working_professional", "Working Professional"
        FREELANCER = "freelancer", "Freelancer"
        OTHER = "other", "Other"

    class Gender(models.TextChoices):
        UNSPECIFIED = "unspecified", "Prefer not to say"
        FEMALE = "female", "Female"
        MALE = "male", "Male"
        OTHER = "other", "Other"

    user = models.OneToOneField(User, on_delete=models.CASCADE, primary_key=True, related_name="profile")
    full_name = models.CharField(max_length=120)
    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)
    gender = models.CharField(
        max_length=16,
        choices=Gender.choices,
        default=Gender.UNSPECIFIED,
        db_index=True,
    )
    age = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(18), MaxValueValidator(99)],
    )
    occupation = models.CharField(
        max_length=32,
        choices=Occupation.choices,
        default=Occupation.STUDENT,
    )
    organization_name = models.CharField(max_length=160, blank=True)
    preferred_city = models.CharField(max_length=80, default="Navi Mumbai")
    preferred_localities = models.JSONField(default=list, blank=True)
    monthly_budget_min = models.PositiveIntegerField(null=True, blank=True)
    monthly_budget_max = models.PositiveIntegerField(null=True, blank=True)
    move_in_date = models.DateField(null=True, blank=True)
    bio = models.TextField(max_length=600, blank=True)
    is_verified = models.BooleanField(default=False)

    def __str__(self) -> str:
        return self.full_name or self.user.email
