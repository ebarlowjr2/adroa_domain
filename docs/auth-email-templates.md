# Supabase email templates

Mail scanners (Microsoft 365 Safe Links, for example) open links before the
recipient does. Supabase's default link is used up by that first visit, so the
recipient sees "This link has expired". These templates link to `/auth/verify`
on our site instead, which only uses the token when the person presses a button.

Set them in Supabase under **Authentication > Email Templates**. Deploy the site
with `/auth/verify` first. The Site URL (**Authentication > URL Configuration**)
must be `https://www.adroadomain.com`, with no slash at the end.

## Reset password

```html
<h2>Reset your password</h2>
<p>Use this link to choose a new password for your Adroa Domain account:</p>
<p><a href="{{ .SiteURL }}/auth/verify?token_hash={{ .TokenHash }}&type=recovery&next={{ .RedirectTo }}">Reset password</a></p>
<p>If you didn't ask for this, you can ignore this email.</p>
```

## Confirm sign up

```html
<h2>Confirm your email</h2>
<p>Use this link to finish setting up your Adroa Domain account:</p>
<p><a href="{{ .SiteURL }}/auth/verify?token_hash={{ .TokenHash }}&type=signup&next={{ .RedirectTo }}">Confirm email</a></p>
<p>If you didn't sign up, you can ignore this email.</p>
```
