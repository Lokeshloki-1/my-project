from django.urls import path

from . import views

urlpatterns = [
    path("", views.index),
    path("api/health", views.health),
    path("api/sarees", views.sarees),
    path("api/sarees/<str:saree_id>", views.saree_image),
    path("api/tryon", views.tryon),
]
