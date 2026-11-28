/* ============================================================
   NUSC Compass — Email delivery (EmailJS, free tier)
   ------------------------------------------------------------
   Sends the 6-digit verification/confirmation codes as REAL
   emails from the project owner's Gmail. The three values below
   are public by design (they ship in the front-end); the Gmail
   connection itself lives in the owner's EmailJS dashboard.
   To move to a backend later: replace sendCodeEmail() with a
   fetch() to your API and keep everything else.
   ============================================================ */

"use strict";

const EMAILJS_PUBLIC_KEY = "3lHdFOZES-6XRxHgi";
const EMAILJS_SERVICE_ID = "service_pk2ec7r";
const EMAILJS_TEMPLATE_ID = "template_g4m4rzv";

emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });

/* Sends the code email. Resolves on success, rejects on failure. */
function sendCodeEmail(toEmail, toName, code) {
  return emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
    to_email: toEmail,
    to_name: toName,
    code: code,
  });
}
