from pydantic import BaseModel, EmailStr, Field, model_validator


class RegisterRequest(BaseModel):
    fullName: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str
    confirmPassword: str
    acceptedTerms: bool

    @model_validator(mode="after")
    def check_password_fields(self):
        validate_password(self.password)
        if self.password != self.confirmPassword:
            raise ValueError("Passwords do not match.")
        if not self.acceptedTerms:
            raise ValueError("Please accept the Terms of Service and Privacy Policy.")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)
    rememberMe: bool = False


class PasswordRequest(BaseModel):
    currentPassword: str
    newPassword: str
    confirmPassword: str


class DeleteAccountRequest(BaseModel):
    currentPassword: str = Field(min_length=1)


class ResetPasswordRequest(BaseModel):
    token: str
    newPassword: str
    confirmPassword: str


class ProfileUpdate(BaseModel):
    fullName: str | None = Field(default=None, min_length=2, max_length=80)
    preferredLanguage: str | None = None
    preferredSourceLang: str | None = None
    preferredTargetLang: str | None = None
    voiceRate: float | None = Field(default=None, ge=0.6, le=1.5)
    voiceAutoPlay: bool | None = None


class PreferencesUpdate(BaseModel):
    preferredLanguage: str | None = None
    preferredSourceLang: str | None = None
    preferredTargetLang: str | None = None
    voiceRate: float | None = Field(default=None, ge=0.6, le=1.5)
    voiceAutoPlay: bool | None = None


class TranslationRequest(BaseModel):
    text: str
    sourceLang: str = "Auto-detect"
    targetLang: str
    mode: str = "text"
    saveToHistory: bool = True


class SavedTranslationRequest(BaseModel):
    originalText: str
    translatedText: str
    sourceLang: str
    targetLang: str
    transliteration: str = ""
    category: str = "General"


class TTSRequest(BaseModel):
    text: str
    language: str = "English"


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class UserResponse(BaseModel):
    id: int
    fullName: str
    email: str
    preferredSourceLang: str
    preferredTargetLang: str
    voiceRate: float
    voiceAutoPlay: bool
    createdAt: str


def validate_password(password: str) -> None:
    if len(password) < 8 or not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        raise ValueError("Password must be at least 8 characters and include both letters and numbers.")
