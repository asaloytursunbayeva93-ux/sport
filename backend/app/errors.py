"""API xatolari. Xabar o'zbekcha shablon bo'lib, frontend uni foydalanuvchi tiliga tarjima qiladi."""
from fastapi import Request
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400, vars: dict | None = None):
        self.message, self.status, self.vars = message, status, vars


async def api_error_handler(_: Request, exc: ApiError):
    return JSONResponse({"detail": exc.message, "vars": exc.vars}, status_code=exc.status)


def not_found(what: str = "Topilmadi"):
    return ApiError(what, 404)


def forbidden(msg: str = "Bu amal uchun huquqingiz yo'q"):
    return ApiError(msg, 403)
