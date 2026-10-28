# Ask Holy Bible — Firebase Authentication email templates

These go in the Firebase console, project **askholybible**, under **Authentication → Templates**. Firebase replaces
`%APP_NAME%`, `%DISPLAY_NAME%`, `%EMAIL%`, `%NEW_EMAIL%` and `%LINK%` when it sends each email.
`%APP_NAME%` comes from **Project settings → General → Public-facing name**, which must be set to `Ask Holy Bible`.
Each email is bilingual (Arabic first, then English), because Firebase sends one custom text whatever the reader's language.

Apply these to every template:
- **Sender name:** `Ask Holy Bible`
- **From:** `noreply@askholybible.firebaseapp.com` for now. Using `noreply@askholybible.com` needs the domain verified in Firebase
  (Templates → Customize domain), with the DNS records it gives added in Cloudflare.
- **Reply to:** `wael.egypt@gmail.com` (the support address in `mobile/src/lib/privacy.json`).

---

## 1. Email address verification

**Subject:** `أكّد بريدك — Ask Holy Bible | Confirm your email`

**Message:**
```html
<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7;color:#2b2118">
  <p>سلام ونعمة يا %DISPLAY_NAME%،</p>
  <p>شكرًا لانضمامك إلى <b>Ask Holy Bible</b>. اضغط على الرابط لتأكيد بريدك:</p>
  <p><a href="%LINK%" style="background:#8a5a2b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">تأكيد البريد</a></p>
  <p style="color:#7a6a5a;font-size:13px">إن لم تنشئ حسابًا بهذا البريد (%EMAIL%) فتجاهل هذه الرسالة.</p>
</div>
<hr style="border:none;border-top:1px solid #e5d9c8;margin:20px 0">
<div dir="ltr" style="font-family:Arial,sans-serif;line-height:1.7;color:#2b2118">
  <p>Grace and peace, %DISPLAY_NAME%,</p>
  <p>Thank you for joining <b>Ask Holy Bible</b>. Tap the link to confirm your email:</p>
  <p><a href="%LINK%" style="background:#8a5a2b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Confirm email</a></p>
  <p style="color:#7a6a5a;font-size:13px">If you did not create an account with %EMAIL%, you can ignore this email.</p>
  <p>— Ask Holy Bible</p>
</div>
```

## 2. Password reset

**Subject:** `تعيين كلمة مرور جديدة — Ask Holy Bible | Reset your password`

**Message:**
```html
<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7;color:#2b2118">
  <p>سلام ونعمة،</p>
  <p>طلبتَ تعيين كلمة مرور جديدة لحسابك (%EMAIL%) في <b>Ask Holy Bible</b>:</p>
  <p><a href="%LINK%" style="background:#8a5a2b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">تعيين كلمة المرور</a></p>
  <p style="color:#7a6a5a;font-size:13px">إن لم تطلب ذلك فتجاهل هذه الرسالة؛ كلمة مرورك الحالية لم تتغيّر.</p>
</div>
<hr style="border:none;border-top:1px solid #e5d9c8;margin:20px 0">
<div dir="ltr" style="font-family:Arial,sans-serif;line-height:1.7;color:#2b2118">
  <p>Grace and peace,</p>
  <p>You asked to set a new password for your <b>Ask Holy Bible</b> account (%EMAIL%):</p>
  <p><a href="%LINK%" style="background:#8a5a2b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Set new password</a></p>
  <p style="color:#7a6a5a;font-size:13px">If you did not ask for this, ignore this email; your password has not changed.</p>
  <p>— Ask Holy Bible</p>
</div>
```

## 3. Email address change

Firebase locks the message text of this template. Set only:
- **Sender name:** `Ask Holy Bible`
- **Subject:** `تغيير بريد حسابك — Ask Holy Bible | Your account email was changed`
