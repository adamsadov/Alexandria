"""
Response shapes shared by several endpoints, for the API docs (/api/docs/).

Views that build a small response by hand reference these in
``@extend_schema(responses=...)`` so the schema shows the real body.
"""
from rest_framework import serializers


class MessageSerializer(serializers.Serializer):
    message = serializers.CharField()


class ErrorSerializer(serializers.Serializer):
    error = serializers.CharField()


class LikeSerializer(serializers.Serializer):
    like_count = serializers.IntegerField()
    message = serializers.CharField()


def extend_serializer(name, base, **fields):
    """
    ``base`` plus extra ``fields``, under component name ``name``: for views
    that add keys to a serializer's output by hand (docs only).
    """
    attrs = dict(fields)
    if hasattr(base, "Meta"):
        meta_fields = getattr(base.Meta, "fields", None)
        extra = {"fields": [*meta_fields, *fields]} if isinstance(meta_fields, (list, tuple)) else {}
        attrs["Meta"] = type("Meta", (base.Meta,), extra)
    return type(name, (base,), attrs)
