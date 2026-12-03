from django.urls import path

from .views import (
    ConversationListCreateView,
    ConversationMessagesView,
    ConversationReadView,
    UserBlockActionView,
    UserBlockListView,
)

urlpatterns = [
    path("conversations/", ConversationListCreateView.as_view(), name="messages-conversations"),
    path(
        "conversations/<uuid:pk>/messages/",
        ConversationMessagesView.as_view(),
        name="messages-list-create",
    ),
    path(
        "conversations/<uuid:pk>/read/",
        ConversationReadView.as_view(),
        name="messages-read",
    ),
    path("blocks/", UserBlockListView.as_view(), name="messages-blocks-list"),
    path("block/<uuid:user_id>/", UserBlockActionView.as_view(), name="messages-block-action"),
]
