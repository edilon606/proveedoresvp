<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Use the scoped catalog-creation permission for department/material creation; keep the general creation permission unchanged so unrelated modules retain their access rules.
- Keep physical samples in their own table with RPC-only transitions and private photos; this preserves legacy appointment history and prevents forged shipment or receipt metadata.
- Enforce sample receipt before new awards with a tender transition trigger; this retains the existing award RPC permissions and other validation rules.
- Phone verification: Twilio Verify (via connector gateway) owns OTP codes, expiry and attempt limits; the server exchanges an approved check for a one-time hashed token that `register_verified_profile` / `claim_verified_phone` consume, so the browser can never mark a phone verified.
- Supplier blocks are copied into `blocked_identities` by trigger and never deleted; registration checks RFC against it so deleted or renamed accounts cannot evade a block.
