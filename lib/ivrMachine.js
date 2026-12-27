/**
 * lib/ivrMachine.js
 * ------------------------------------------------------------
 * Telecom webhook response builder for Twilio / Asterisk / Nepal Telecom
 * SIP gateways. Uses the exact same IVR catalog and live store data as
 * the in-browser 55555 phone simulator.
 */

import { APPOINTMENT_SLOTS, HELPLINE_NUMBER, SERVICE_CATALOG } from './ivrData';

/**
 * escapeXml(text)
 * Purpose: Escapes special XML characters so generated TwiML is always valid.
 */
function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * buildTwimlResponse({ digits, baseUrl, state })
 * Purpose: Produces both Twilio TwiML XML and structured JSON describing
 *   what a real phone carrier should play and gather next.
 */
export function buildTwimlResponse({ digits = '', baseUrl = '', state }) {
  const cleanDigits = String(digits || '').trim();
  const actionUrl = `${baseUrl || ''}/api/ivr/webhook`;

  let promptEn =
    'Welcome to Nagar Sathi 55555, Tilottama Ward 5. Press 1 for document services, 2 to file a voice complaint, 3 to track status, 4 for live ward notice, 5 for projects, 7 for appointments, or 8 for a callback.';
  let promptNe =
    'नगर साथीमा स्वागत छ। १ सेवा, २ गुनासो, ३ अवस्था, ४ सूचना, ५ योजना, ६ मूल्याङ्कन, ७ भेट्ने समय, ८ सहयोग।';
  let audioClip = 'prompt-01.mp3';
  let gatherMode = 'dtmf';

  if (cleanDigits === '1') {
    promptEn =
      'Document services: ' +
      SERVICE_CATALOG.map((service) => `${service.key} for ${service.titleEn}`).join(', ') +
      '. Press 0 to return to the main menu.';
    promptNe =
      '१ जन्मदर्ता, २ सामाजिक सुरक्षा, ३ नागरिकता सिफारिस, ४ विवाह दर्ता, ५ मृत्युदर्ता, ६ बसाइँसराइ।';
    audioClip = 'prompt-02.mp3';
  } else if (cleanDigits === '2') {
    promptEn =
      'Complaint reporting. Please describe your issue after the beep, or press 1 for Drainage, 2 for Road, 3 for Streetlight, 4 for Waste, 5 for Water Supply, 6 for Emergency.';
    promptNe = '१ ढल, २ सडक, ३ सडक बत्ती, ४ फोहोर।';
    audioClip = 'prompt-03.mp3';
    gatherMode = 'record';
  } else if (cleanDigits === '3') {
    promptEn =
      'Please enter your numeric case reference followed by hash. For example, 2041 for Social Security.';
    promptNe = 'नम्बर लेखेर ह्यास थिच्नुहोस्।';
    audioClip = 'prompt-06.mp3';
  } else if (cleanDigits === '4') {
    promptEn = state?.closed
      ? `The ward office is currently closed. Notice: ${state.notice}`
      : `Live ward notice: ${state?.notice || 'No active notice.'}`;
    promptNe = state?.closed ? 'कार्यालय बन्द छ।' : state?.noticeNe || 'वडा सूचना स्क्रिनमा हेर्नुहोस्।';
    audioClip = state?.closed ? 'prompt-28.mp3' : 'prompt-45.mp3';
  } else if (cleanDigits === '5') {
    const project = state?.projects?.[0];
    promptEn = project
      ? `Current ward project: ${project.titleEn} is ${project.progress} percent complete. ${project.updated}.`
      : 'School drainage upgrade is 60 percent complete.';
    promptNe = 'विद्यालय नजिक ढल निर्माण साठी प्रतिशत सम्पन्न।';
    audioClip = 'prompt-29.mp3';
  } else if (cleanDigits === '6') {
    promptEn = 'Enter your numeric case ID followed by hash to confirm resolution or rate service.';
    promptNe = 'नम्बर लेखेर ह्यास थिच्नुहोस्।';
    audioClip = 'prompt-06.mp3';
  } else if (cleanDigits === '7') {
    const booked = new Set((state?.cases || []).map((item) => item.slot).filter(Boolean));
    const free = APPOINTMENT_SLOTS.filter((slot) => !booked.has(slot));
    promptEn = state?.closed
      ? 'Ward office is currently closed. Appointment booking is paused.'
      : `Available Monday appointment slots: ${free.join(', ') || 'None'}. Enter your reference ID followed by hash.`;
    promptNe = state?.closed ? 'कार्यालय बन्द छ।' : 'सोमबार समय छान्नुहोस्।';
    audioClip = state?.closed ? 'prompt-28.mp3' : 'prompt-25.mp3';
  } else if (cleanDigits === '8') {
    promptEn = 'Callback requested. Enter your 10 digit phone number followed by hash, or press 1 to use your caller ID.';
    promptNe = 'सम्पर्क अनुरोध गर्न १ थिच्नुहोस्।';
    audioClip = 'prompt-10.mp3';
  }

  const audioUrl = baseUrl ? `${baseUrl}/ivr/${audioClip}` : `/ivr/${audioClip}`;

  const twiml =
    gatherMode === 'record'
      ? `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Play>${escapeXml(audioUrl)}</Play>
  <Say language="en-US">${escapeXml(promptEn)}</Say>
  <Record maxLength="30" action="${escapeXml(actionUrl)}" playBeep="true" />
  <Gather numDigits="1" action="${escapeXml(actionUrl)}" method="POST" timeout="8">
    <Say language="en-US">Or press 1 to 6 to pick a category.</Say>
  </Gather>
</Response>`
      : `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" action="${escapeXml(actionUrl)}" method="POST" timeout="10">
    <Play>${escapeXml(audioUrl)}</Play>
    <Say language="en-US">${escapeXml(promptEn)}</Say>
  </Gather>
  <Say language="en-US">Thank you for calling Nagar Sathi ${HELPLINE_NUMBER}.</Say>
</Response>`;

  return {
    twiml,
    json: {
      helpline: HELPLINE_NUMBER,
      digitsReceived: cleanDigits || '(root)',
      mode: gatherMode,
      audioClip: `/ivr/${audioClip}`,
      promptNe,
      promptEn,
      nextActionUrl: '/api/ivr/webhook',
    },
  };
}
