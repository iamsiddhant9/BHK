from apps.accounts.models import User, UserProfile


def get_user_gender(user: User) -> str:
    """Return normalized gender slug for the given user."""
    profile = getattr(user, "profile", None)
    return (getattr(profile, "gender", "") or UserProfile.Gender.UNSPECIFIED).strip().lower()


def is_gender_compatible_for_flatmate(viewer: User, candidate: User) -> bool:
    """Ensure female flatmates only discover/match females, and non-females never see females."""
    viewer_gender = get_user_gender(viewer)
    candidate_gender = get_user_gender(candidate)
    if viewer_gender == UserProfile.Gender.FEMALE or candidate_gender == UserProfile.Gender.FEMALE:
        return (
            viewer_gender == UserProfile.Gender.FEMALE
            and candidate_gender == UserProfile.Gender.FEMALE
        )
    return True
