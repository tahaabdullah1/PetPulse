# WhatsApp appointment booking, reschedule and cancel

This feature is kept on the `feature/whatsapp-appointments` branch until it is
approved for `main`. It does not change existing appointments, pets, slots or
users. It adds one short-lived `whatsappappointmentsessions` collection for
the current step of a WhatsApp conversation; sessions expire after 15 minutes.

## How it works

1. A customer writes on WhatsApp, for example `Appointment book karni hai`.
2. Chatwoot forwards the message through the existing PetPulse bridge to the
   Chatwoot AI Bot n8n workflow.
3. The workflow first calls `POST http://api:5000/api/integrations/whatsapp/appointments`
   with `x-n8n-secret`, the sender phone and the message text.
4. The backend only handles book/cancel/reschedule conversations. It identifies
   the owner by the WhatsApp number saved in My Profile, offers numbered
   pets/appointments/slots, asks for a reason when booking, and requires YES
   before changing anything.
5. Booking locks the slot atomically, so the same slot cannot be booked from
   the website or another WhatsApp conversation at the same time.
6. Reschedule locks the new slot before moving the appointment and freeing the
   old slot. Cancel frees the slot.
7. Any other message returns `handled: false`, and the existing Gemini bot
   answers it normally.

## Activation after merging to main

1. Pull `main` on AWS and rebuild only the API:
   `docker compose up -d --build api`
2. Re-import `deploy/n8n-workflows/chatwoot-ai-bot.json` into n8n, or add the
   Appointment Handler, Appointment Handled? and Format Appointment Reply
   nodes to the live workflow.
3. In Appointment Handler, replace `REPLACE_ME_N8N_WEBHOOK_SECRET` with the
   server `N8N_WEBHOOK_SECRET` locally. Never paste the secret in chat.
4. Verify the workflow path is still `chatwoot-bot`, publish it, then test:
   book, reschedule and cancel from a mobile whose number is saved in
   My Profile. Also test a normal question to confirm Gemini still replies.
