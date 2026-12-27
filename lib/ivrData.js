/**
 * lib/ivrData.js
 * ------------------------------------------------------------
 * Central catalog for the Nagar Sathi 55555 Voice-to-Web Bridge.
 * Keeps IVR prompts, Nepali voice-clip texts, ward services,
 * civic categories, sample AI utterances, sector blueprints, and
 * the initial demo state in one clean, readable place.
 */

export const HELPLINE_NUMBER = '55555';
export const DEMO_PIN = '1234';
export const DEFAULT_CALLER_PHONE = '9847-550123';
export const MAX_VOICE_RECORDING_SEC = 35;
export const APPOINTMENT_SLOTS = ['10:30 AM', '11:30 AM', '2:00 PM'];

/**
 * Bilingual prompt catalog for every Keypad IVR state.
 * The Nepali strings match exact keys in `lib/voiceClips.json` wherever
 * a bundled `ne-NP-HemkalaNeural` MP3 recording is available.
 */
export const IVR_MENUS = {
  idle: {
    ne: 'कल सुरु गर्नुहोस्।',
    en: 'Dial 55555 and press Call to connect.',
  },
  main: {
    ne: '१ सेवा, २ गुनासो, ३ अवस्था, ४ सूचना, ५ योजना, ६ मूल्याङ्कन, ७ भेट्ने समय, ८ सहयोग, * कार्यक्रमहरू।',
    en: '1 Services · 2 Complaint · 3 Status · 4 Notices · 5 Projects · 6 Feedback · 7 Appointment · 8 Callback · * Events',
  },
  events: {
    ne: 'कार्यक्रमको अवस्था सुन्न १ देखि ४ थिच्नुहोस्।',
    en: 'Press 1 to 4 to hear live status of Ward authority events.',
  },
  service: {
    ne: '१ जन्मदर्ता, २ सामाजिक सुरक्षा, ३ नागरिकता सिफारिस, ४ विवाह दर्ता, ५ मृत्युदर्ता, ६ बसाइँसराइ।',
    en: '1 Birth · 2 Social Security · 3 Citizenship Rec. · 4 Marriage · 5 Death · 6 Migration',
  },
  issue: {
    ne: '१ ढल, २ सडक, ३ सडक बत्ती, ४ फोहोर, ५ खानेपानी, ६ आकस्मिक खतरा।',
    en: '1 Drainage · 2 Road · 3 Streetlight · 4 Waste · 5 Water Supply · 6 Emergency',
  },
  ward: {
    ne: 'वडा नम्बर १ देखि १७ लेखेर ह्यास थिच्नुहोस्।',
    en: 'Enter ward number (1–17) then #',
  },
  place: {
    ne: '१ विद्यालय नजिक, २ मणिग्राम बजार, ३ स्वास्थ्य चौकी मार्ग, ४ मिलन चोक।',
    en: '1 School Gate · 2 Manigram Market · 3 Health Post · 4 Milan Chowk',
  },
  voiceNote: {
    ne: 'आफ्नो समस्या अधिकतम ३५ सेकेन्डसम्म आवाजमा रेकर्ड गर्नुहोस्, अनि पठाउन १ थिच्नुहोस्।',
    en: 'Record your problem description (max 35s), then press 1 to submit.',
  },
  confirm: {
    ne: 'गुनासो पठाउन १ थिच्नुहोस्।',
    en: 'Press 1 to submit complaint.',
  },
  ref: {
    ne: 'नम्बर लेखेर ह्यास थिच्नुहोस्।',
    en: 'Enter numeric case ID then # (try 2041, 10245, 1019)',
  },
  pin: {
    ne: 'नमुना पिन लेखेर ह्यास थिच्नुहोस्।',
    en: 'Enter demo PIN (1234) then #',
  },
  feedback: {
    ne: 'समस्या समाधान भयो? १ भयो, २ भएन।',
    en: 'Was the issue resolved? 1 Yes (Close) · 2 No (Reopen)',
  },
  rate: {
    ne: 'एकदेखि पाँचसम्म अंक दिनुहोस्।',
    en: 'Rate ward service from 1 to 5.',
  },
  slot: {
    ne: 'सोमबार समय छान्नुहोस्।',
    en: 'Select an available Monday appointment slot.',
  },
    callback: {
    ne: 'सम्पर्क अनुरोध गर्न १ थिच्नुहोस्, वा नम्बर लेख्न २ थिच्नुहोस्।',
    en: '1 Use caller ID · 2 Enter custom phone number',
  },
  done: {
    ne: 'मुख्य मेनुमा फर्कन शून्य थिच्नुहोस्।',
    en: 'Press 0 for main menu, or 9 to replay.',
  },
};

/**
 * Exact Nepali phrases mapped to bundled MP3 files for case statuses.
 */
export const STATUS_VOICE_NE = {
  'Under review': 'आवेदन जाँच हुँदैछ। अहिले वडा कार्यालय आउनु पर्दैन।',
  'Correction needed': 'कागजात सच्याउनुहोस्।',
  'Ready to book': 'भेट्ने समय लिनुहोस्।',
  'Appointment booked': 'सोमबार सक्कल कागजात ल्याउनुहोस्।',
  Reported: 'दर्ता भयो।',
  Reopened: 'पुनः जाँचका लागि पठाइयो।',
  'In progress': 'काम हुँदैछ।',
  'Awaiting confirmation': 'समाधान पुष्टि गर्नुहोस्।',
  Closed: 'समाधान भयो।',
  Completed: 'सम्पन्न भयो।',
  'Callback requested': 'दर्ता भयो।',
  Contacted: 'सम्पन्न भयो।',
};

/**
 * Human-readable Nepali status labels for UI badges.
 */
export const STATUS_LABELS_NE = {
  'Under review': 'जाँच हुँदैछ',
  'Correction needed': 'कागजात सच्याउनुहोस्',
  'Ready to book': 'भेट्ने समय लिनुहोस्',
  'Appointment booked': 'भेट तय भयो',
  'Originals verified': 'सक्कल जाँच भयो',
  Completed: 'सम्पन्न',
  Reported: 'दर्ता भयो',
  'In progress': 'काम हुँदैछ',
  'Awaiting confirmation': 'पुष्टि बाँकी',
  Reopened: 'पुनः जाँच',
  Closed: 'समाधान भयो',
  'Callback requested': 'सम्पर्क अनुरोध',
  Contacted: 'सम्पर्क भयो',
};

/**
 * Six real Nepali local government services accessible via Keypad 1 → 1..6.
 * `voiceTextNe` matches the exact bundled MP3 clip key in `lib/voiceClips.json`.
 */
export const SERVICE_CATALOG = [
  {
    key: '1',
    slug: 'birth-registration',
    titleEn: 'Birth Registration',
    titleNe: 'जन्मदर्ता',
    voiceTextNe:
      'जन्मदर्ताका लागि: अस्पतालको जन्म प्रतिवेदन, बाबुआमाको नागरिकता र विवाह दर्ता प्रमाणपत्र चाहिन्छ। ३५ दिनभित्र निःशुल्क छ।',
    voiceTextEn:
      'Birth registration requires hospital birth report, parents’ citizenship certificates, and marriage registration certificate. Free within 35 days.',
    feeNpr: 0,
    processingDays: 1,
    wardDesk: 'Desk 2 — Vital Registration Unit (पञ्जीकरण शाखा)',
    documentsEn: [
      'Hospital birth report or health post record',
      'Parents’ citizenship certificates (copies)',
      'Parents’ marriage registration certificate',
      'Free if registered within 35 days of birth',
    ],
    documentsNe: [
      'अस्पतालको जन्म प्रतिवेदन वा स्वास्थ्य संस्थाको कागज',
      'बाबुआमाको नागरिकता प्रमाणपत्र',
      'बाबुआमाको विवाह दर्ता प्रमाणपत्र',
      '३५ दिनभित्र दर्ता गर्दा निःशुल्क',
    ],
  },
  {
    key: '2',
    slug: 'social-security',
    titleEn: 'Social Security Allowance',
    titleNe: 'सामाजिक सुरक्षा भत्ता',
    voiceTextNe:
      'सामाजिक सुरक्षा भत्ताका लागि: नागरिकता प्रमाणपत्र, पासपोर्ट साइजको २ प्रति फोटो र बैंक खाता विवरण चाहिन्छ।',
    voiceTextEn:
      'Social security allowance requires citizenship certificate, 2 passport-size photos, and bank account details.',
    feeNpr: 0,
    processingDays: 3,
    wardDesk: 'Desk 3 — Social Welfare Desk (सामाजिक सुरक्षा)',
    documentsEn: [
      'Nepali citizenship certificate (original + copy)',
      '2 recent passport-size photographs',
      'Bank account details (for direct deposit)',
      'Eligibility proof (if single woman / disability)',
    ],
    documentsNe: [
      'नागरिकता प्रमाणपत्र (सक्कल र प्रतिलिपि)',
      'पासपोर्ट साइजको २ प्रति फोटो',
      'बैंक खाता विवरण',
      'अन्य पात्रता प्रमाण (लागू भएमा)',
    ],
  },
  {
    key: '3',
    slug: 'citizenship',
    titleEn: 'Citizenship Recommendation',
    titleNe: 'नागरिकता सिफारिस',
    voiceTextNe:
      'नागरिकता सिफारिसका लागि: जन्मदर्ता वा शैक्षिक प्रमाणपत्र, बाबुआमाको नागरिकता, २ प्रति फोटो र वडा निवेदन चाहिन्छ।',
    voiceTextEn:
      'Citizenship recommendation requires birth or academic certificate, parents’ citizenship certificates, 2 photos, and ward application.',
    feeNpr: 200,
    processingDays: 1,
    wardDesk: 'Desk 1 — Ward Secretary (वडा सचिव)',
    documentsEn: [
      'Birth registration or academic certificate',
      'Parents’ citizenship certificates (copies)',
      '2 recent passport-size photographs',
      'Completed ward application form',
    ],
    documentsNe: [
      'जन्मदर्ता वा शैक्षिक प्रमाणपत्र',
      'बाबुआमाको नागरिकता प्रमाणपत्र',
      '२ प्रति पासपोर्ट साइज फोटो',
      'वडा कार्यालयको निवेदन फारम',
    ],
  },
  {
    key: '4',
    slug: 'marriage-registration',
    titleEn: 'Marriage Registration',
    titleNe: 'विवाह दर्ता',
    voiceTextNe:
      'विवाह दर्ताका लागि: श्रीमान्-श्रीमती दुवैको नागरिकता, पासपोर्ट साइजको फोटो र दुवै जनाको उपस्थिति चाहिन्छ।',
    voiceTextEn:
      'Marriage registration requires citizenship certificates of both spouses, passport-size photos, and presence of both applicants.',
    feeNpr: 0,
    processingDays: 1,
    wardDesk: 'Desk 2 — Vital Registration Unit (पञ्जीकरण शाखा)',
    documentsEn: [
      'Citizenship certificates of both spouses',
      'Recent passport-size photos of both spouses',
      'Presence of both husband and wife at the ward',
    ],
    documentsNe: [
      'श्रीमान्-श्रीमती दुवैको नागरिकता प्रमाणपत्र',
      'दुवैको पासपोर्ट साइज फोटो',
      'दुवै जनाको स्वयं उपस्थिति',
    ],
  },
  {
    key: '5',
    slug: 'death-registration',
    titleEn: 'Death Registration',
    titleNe: 'मृत्युदर्ता',
    voiceTextNe:
      'मृत्युदर्ताका लागि: अस्पतालको मृत्यु प्रमाणपत्र वा वडा सर्जमिन, मृतकको नागरिकता र सूचकको नागरिकता चाहिन्छ।',
    voiceTextEn:
      'Death registration requires hospital death certificate or ward verification, deceased’s citizenship, and informant’s citizenship.',
    feeNpr: 0,
    processingDays: 1,
    wardDesk: 'Desk 2 — Vital Registration Unit (पञ्जीकरण शाखा)',
    documentsEn: [
      'Hospital death certificate (or ward sarjamin)',
      'Deceased person’s citizenship certificate',
      'Informant’s citizenship certificate',
    ],
    documentsNe: [
      'अस्पतालको मृत्यु प्रमाणपत्र वा वडा सर्जमिन',
      'मृतकको नागरिकता प्रमाणपत्र',
      'सूचकको नागरिकता प्रमाणपत्र',
    ],
  },
  {
    key: '6',
    slug: 'migration',
    titleEn: 'Migration Registration',
    titleNe: 'बसाइँसराइ दर्ता',
    voiceTextNe:
      'बसाइँसराइ दर्ताका लागि: नागरिकता प्रमाणपत्र, अघिल्लो वडाको बसाइँसराइ पत्र, लालपुर्जा वा घरबहाल सम्झौता र परिवार विवरण चाहिन्छ।',
    voiceTextEn:
      'Migration registration requires citizenship certificate, transfer letter from previous ward, land ownership or rental agreement, and family details.',
    feeNpr: 100,
    processingDays: 2,
    wardDesk: 'Desk 1 — Ward Secretary (वडा सचिव)',
    documentsEn: [
      'Citizenship certificate of applicant',
      'Migration transfer letter from previous ward',
      'Land ownership (Lalpurja) or rental agreement',
      'Full family member details',
    ],
    documentsNe: [
      'निवेदकको नागरिकता प्रमाणपत्र',
      'अघिल्लो वडाको बसाइँसराइ पत्र',
      'लालपुर्जा वा घरबहाल सम्झौता',
      'परिवारको विवरण',
    ],
  },
];

/**
 * Six civic complaint categories accessible from Keypad 2 → 1..6.
 */
export const ISSUE_CATEGORIES = [
  { key: '1', id: 'Drainage', labelEn: 'Drainage', labelNe: 'ढल / नाली', priority: 'High' },
  { key: '2', id: 'Road', labelEn: 'Road & Pothole', labelNe: 'सडक / खाल्डो', priority: 'High' },
  { key: '3', id: 'Streetlight', labelEn: 'Streetlight', labelNe: 'सडक बत्ती', priority: 'Medium' },
  { key: '4', id: 'Waste', labelEn: 'Waste Management', labelNe: 'फोहोर व्यवस्थापन', priority: 'Normal' },
  { key: '5', id: 'Water Supply', labelEn: 'Water Supply', labelNe: 'खानेपानी', priority: 'High' },
  { key: '6', id: 'Emergency', labelEn: 'Emergency Hazard', labelNe: 'आकस्मिक खतरा', priority: 'Critical' },
];

/**
 * Ward-specific local landmarks for ALL 17 wards of Tilottama Municipality.
 * When a citizen enters any ward number (1–17) on the 55555 keypad phone,
 * the IVR shows and reads THAT exact ward's landmarks — never identical ones.
 */
export const WARD_LANDMARKS = {
  1: [
    { key: '1', labelEn: 'Shankarnagar Chowk', labelNe: 'शंकरनगर चोक' },
    { key: '2', labelEn: 'Drivertole', labelNe: 'ड्राइभरटोल' },
    { key: '3', labelEn: 'Near Banbatika', labelNe: 'वनबाटिका नजिक' },
    { key: '4', labelEn: 'Chaparhatti', labelNe: 'चपरहट्टी' },
  ],
  2: [
    { key: '1', labelEn: 'Yogikuti Chowk', labelNe: 'योगीकुटी चोक' },
    { key: '2', labelEn: 'Jyotinagar', labelNe: 'ज्योतिनगर' },
    { key: '3', labelEn: 'Siddhartha Highway Side', labelNe: 'सिद्धार्थ राजमार्ग किनार' },
    { key: '4', labelEn: 'Lower Yogikuti', labelNe: 'तल्लो योगीकुटी' },
  ],
  3: [
    { key: '1', labelEn: 'Janakinagar Chowk', labelNe: 'जानकीनगर चोक' },
    { key: '2', labelEn: 'Sirjananagar', labelNe: 'सिर्जनानगर' },
    { key: '3', labelEn: 'Near Tilottama Park', labelNe: 'तिलोत्तमा पार्क नजिक' },
    { key: '4', labelEn: 'Dandatole', labelNe: 'डाँडाटोल' },
  ],
  4: [
    { key: '1', labelEn: 'Dingarnagar Chowk', labelNe: 'डिंगरनगर चोक' },
    { key: '2', labelEn: 'Shantinagar', labelNe: 'शान्तिनगर' },
    { key: '3', labelEn: 'Laxmi Chowk', labelNe: 'लक्ष्मी चोक' },
    { key: '4', labelEn: 'Near Ward 4 Office', labelNe: 'वडा ४ कार्यालय नजिक' },
  ],
  5: [
    { key: '1', labelEn: 'Near School Gate', labelNe: 'विद्यालय नजिक' },
    { key: '2', labelEn: 'Near Manigram Market', labelNe: 'मणिग्राम बजार' },
    { key: '3', labelEn: 'Health Post Lane', labelNe: 'स्वास्थ्य चौकी मार्ग' },
    { key: '4', labelEn: 'Milan Chowk', labelNe: 'मिलन चोक' },
  ],
  6: [
    { key: '1', labelEn: 'Kunjalapur', labelNe: 'कुञ्जलापुर' },
    { key: '2', labelEn: 'West Manigram', labelNe: 'पश्चिम मणिग्राम' },
    { key: '3', labelEn: 'Bhalwari Border', labelNe: 'भलवारी सिमाना' },
    { key: '4', labelEn: 'Naya Mill Marg', labelNe: 'नयाँ मिल मार्ग' },
  ],
  7: [
    { key: '1', labelEn: 'Bhalwari Chowk', labelNe: 'भलवारी चोक' },
    { key: '2', labelEn: 'Near Depot', labelNe: 'डिपो नजिक' },
    { key: '3', labelEn: 'Industrial Area', labelNe: 'औद्योगिक क्षेत्र' },
    { key: '4', labelEn: 'South Bhalwari', labelNe: 'दक्षिण भलवारी' },
  ],
  8: [
    { key: '1', labelEn: 'Karahiya Chowk', labelNe: 'करहिया चोक' },
    { key: '2', labelEn: 'Charnumber', labelNe: 'चार नम्बर' },
    { key: '3', labelEn: 'Pragati Tole', labelNe: 'प्रगति टोल' },
    { key: '4', labelEn: 'Near Irrigation Canal', labelNe: 'नहर नजिक' },
  ],
  9: [
    { key: '1', labelEn: 'Manglapur Chowk', labelNe: 'मंगलापुर चोक' },
    { key: '2', labelEn: 'Keuli', labelNe: 'केउली' },
    { key: '3', labelEn: 'Near Police Post', labelNe: 'प्रहरी चौकी नजिक' },
    { key: '4', labelEn: 'Haat Bazaar Area', labelNe: 'हाटबजार क्षेत्र' },
  ],
  10: [
    { key: '1', labelEn: 'Kanchhibazar', labelNe: 'काँछीबजार' },
    { key: '2', labelEn: 'Semara', labelNe: 'सेमरा' },
    { key: '3', labelEn: 'Kanchhi Chowk', labelNe: 'काँछी चोक' },
    { key: '4', labelEn: 'School Tole', labelNe: 'स्कुल टोल' },
  ],
  11: [
    { key: '1', labelEn: 'Madhawaliya Chowk', labelNe: 'मधौलिया चोक' },
    { key: '2', labelEn: 'Shivapur', labelNe: 'शिवपुर' },
    { key: '3', labelEn: 'Ganesh Tole', labelNe: 'गणेश टोल' },
    { key: '4', labelEn: 'Near Agro Center', labelNe: 'कृषि केन्द्र नजिक' },
  ],
  12: [
    { key: '1', labelEn: 'Bijuwa', labelNe: 'बिजुवा' },
    { key: '2', labelEn: 'Mudiyari', labelNe: 'मुडियारी' },
    { key: '3', labelEn: 'Nayabasti', labelNe: 'नयाँबस्ती' },
    { key: '4', labelEn: 'Near Community Forest', labelNe: 'सामुदायिक वन नजिक' },
  ],
  13: [
    { key: '1', labelEn: 'Tikuligadh Chowk', labelNe: 'टिकुलीगढ चोक' },
    { key: '2', labelEn: 'Chilhiya Marg', labelNe: 'चिल्हिया मार्ग' },
    { key: '3', labelEn: 'Bagauli', labelNe: 'बगौली' },
    { key: '4', labelEn: 'Near Pakki Bridge', labelNe: 'पक्की पुल नजिक' },
  ],
  14: [
    { key: '1', labelEn: 'Supauli', labelNe: 'सुपौली' },
    { key: '2', labelEn: 'Koilihawa', labelNe: 'कोइलीहवा' },
    { key: '3', labelEn: 'Bagar Tole', labelNe: 'बगर टोल' },
    { key: '4', labelEn: 'Near Health Unit', labelNe: 'स्वास्थ्य एकाइ नजिक' },
  ],
  15: [
    { key: '1', labelEn: 'Kotihawa Chowk', labelNe: 'कोटिहवा चोक' },
    { key: '2', labelEn: 'Siktahan Marg', labelNe: 'सिक्टहन मार्ग' },
    { key: '3', labelEn: 'Hotel Area', labelNe: 'होटल क्षेत्र' },
    { key: '4', labelEn: 'Highway Chowk', labelNe: 'राजमार्ग चोक' },
  ],
  16: [
    { key: '1', labelEn: 'Madhubani', labelNe: 'मधुवनी' },
    { key: '2', labelEn: 'Bihari Tole', labelNe: 'बिहारी टोल' },
    { key: '3', labelEn: 'Near Irrigation Dam', labelNe: 'सिँचाइ बाँध नजिक' },
    { key: '4', labelEn: 'Ward 16 Center', labelNe: 'वडा १६ केन्द्र' },
  ],
  17: [
    { key: '1', labelEn: 'Gangolia Chowk', labelNe: 'गंगोलिया चोक' },
    { key: '2', labelEn: 'Purano Bazaar', labelNe: 'पुरानो बजार' },
    { key: '3', labelEn: 'Near Tinau Bridge', labelNe: 'तिनाउ पुल नजिक' },
    { key: '4', labelEn: 'Vidyalaya Tole', labelNe: 'विद्यालय टोल' },
  ],
};

/**
 * Bundled `ne-NP-HemkalaNeural` MP3 clip for each Tilottama ward's landmarks.
 * Ward 5 reuses the existing `prompt-52.mp3`; wards 1–4 and 6–17 use `prompt-72..87.mp3`.
 */
export const WARD_LANDMARK_MP3 = {
  1: 'prompt-72.mp3',
  2: 'prompt-73.mp3',
  3: 'prompt-74.mp3',
  4: 'prompt-75.mp3',
  5: 'prompt-52.mp3',
  6: 'prompt-76.mp3',
  7: 'prompt-77.mp3',
  8: 'prompt-78.mp3',
  9: 'prompt-79.mp3',
  10: 'prompt-80.mp3',
  11: 'prompt-81.mp3',
  12: 'prompt-82.mp3',
  13: 'prompt-83.mp3',
  14: 'prompt-84.mp3',
  15: 'prompt-85.mp3',
  16: 'prompt-86.mp3',
  17: 'prompt-87.mp3',
};

/**
 * getLandmarksForWard(wardNumber)
 * Purpose: Returns the 4 local landmarks specific to the given ward (1–17).
 */
export function getLandmarksForWard(wardNumber) {
  const num = Number(wardNumber);
  if (WARD_LANDMARKS[num]) return WARD_LANDMARKS[num];
  return WARD_LANDMARKS[5];
}

/**
 * Default Ward 5 landmarks kept for backwards compatibility.
 */
export const LANDMARKS = WARD_LANDMARKS[5];

/**
 * Valid live statuses for Ward Authority Events.
 */
export const EVENT_STATUSES = ['Ongoing', 'Upcoming', 'Completed', 'Postponed'];

/**
 * Valid officer/citizen workflow transitions for each case status.
 */
export const STATUS_TRANSITIONS = {
  'Under review': ['Correction needed', 'Ready to book'],
  'Correction needed': ['Under review'],
  'Ready to book': ['Appointment booked'],
  'Appointment booked': ['Originals verified', 'Ready to book'],
  'Originals verified': ['Completed'],
  Reported: ['In progress'],
  Reopened: ['In progress'],
  'In progress': ['Awaiting confirmation'],
  'Awaiting confirmation': ['Closed', 'Reopened'],
  'Callback requested': ['Contacted'],
};

/**
 * Creates a fresh deep copy of the initial Tilottama Ward 5 demo dataset.
 * Purpose: Guarantees predictable demo data on first boot and after Reset Demo.
 */
export function createSeedState() {
  return {
    closed: false,
    notice:
      'Ward 5 consultation: Drainage upgrade near Manigram School this Friday at 11 AM. Senior citizen allowance renewal is open all week.',
    noticeNe:
      'वडा ५ सूचना: विद्यालय नजिक ढल निर्माण छलफल शुक्रबार बिहान ११ बजे। ज्येष्ठ नागरिक भत्ता नवीकरण यस हप्ता खुला छ।',
    events: [
      {
        id: 'EVT-01',
        titleEn: 'Free Health & Polio Vaccination Camp',
        titleNe: 'निःशुल्क स्वास्थ्य तथा खोप शिविर',
        status: 'Ongoing',
        authority: 'Ward 5 Health Post',
        dateLabel: 'Today, 9:00 AM – 4:00 PM',
        venue: 'Tilottama Ward 5 Health Post',
        note: 'Doctors and vaccination desk are open right now. Bring child health card.',
      },
      {
        id: 'EVT-02',
        titleEn: 'Senior Citizen Allowance Renewal Camp',
        titleNe: 'ज्येष्ठ नागरिक भत्ता नवीकरण शिविर',
        status: 'Upcoming',
        authority: 'Social Welfare Unit',
        dateLabel: 'Monday, 10:00 AM – 3:00 PM',
        venue: 'Ward 5 Office Courtyard',
        note: 'Priority seating for citizens aged 68+. Bring citizenship and bank passbook.',
      },
      {
        id: 'EVT-03',
        titleEn: 'Public Hearing on Drainage & Roads',
        titleNe: 'ढल तथा सडक सार्वजनिक सुनुवाइ',
        status: 'Upcoming',
        authority: 'Ward Chairperson Office',
        dateLabel: 'Friday, 11:00 AM',
        venue: 'Manigram School Hall',
        note: 'Open community review of Ward 5 drainage budget and progress.',
      },
      {
        id: 'EVT-04',
        titleEn: 'Ward Cleanliness & Waste Segregation Drive',
        titleNe: 'वडा सरसफाइ तथा फोहोर वर्गीकरण अभियान',
        status: 'Completed',
        authority: 'Ward Sanitation Committee',
        dateLabel: 'Yesterday, 7:00 AM – 10:00 AM',
        venue: 'Milan Chowk to Manigram Bazaar',
        note: 'Completed with 140 residents participating; 3 new bins installed.',
      },
    ],
    projects: [
      {
        id: 'PRJ-01',
        titleEn: 'School Gate Drainage Upgrade',
        titleNe: 'विद्यालय नजिक ढल निर्माण',
        progress: 60,
        budgetLabel: 'NPR 18.5 Lakh',
        updated: 'Active • Field crew on site',
      },
      {
        id: 'PRJ-02',
        titleEn: 'Milan Chowk Solar Streetlights',
        titleNe: 'मिलन चोक सौर्य सडक बत्ती',
        progress: 85,
        budgetLabel: 'NPR 12.0 Lakh',
        updated: '17 of 20 poles installed',
      },
    ],
    cases: [
      {
        id: 'SS-2041',
        name: 'Maya Thapa',
        type: 'Social security',
        status: 'Under review',
        channel: 'keypad-ivr',
        priority: 'Normal',
        note: 'Allowance renewal documents received and queued for Ward Secretary review.',
        history: ['Under review • Allowance renewal queued for verification'],
      },
      {
        id: 'NS-10245',
        name: 'Aarav Sharma',
        type: 'Birth registration',
        status: 'Correction needed',
        channel: 'web',
        priority: 'Normal',
        note: 'Please replace the blurred hospital birth report.',
        history: ['Correction needed • Please replace the blurred hospital report.', 'Submitted'],
      },
      {
        id: 'CMP-1019',
        name: 'Ward 5',
        ward: 5,
        type: 'Drainage',
        status: 'Awaiting confirmation',
        channel: 'keypad-ivr',
        priority: 'High',
        reportCount: 1,
        note: 'Culvert cover slab repaired near ward health post. Dial 55555 → 6 → 1019# to confirm or reopen.',
        location: { area: 'Health Post Lane' },
        history: [
          'Awaiting confirmation • Culvert cover slab repaired near ward health post.',
          'In progress • Assigned to Ward 5 field team',
          'Reported • Damaged culvert cover slab near ward health post.',
        ],
      },
      {
        id: 'CMP-1017',
        name: 'Ward 5',
        ward: 5,
        type: 'Drainage',
        status: 'In progress',
        channel: 'keypad-ivr',
        priority: 'Critical',
        reportCount: 3,
        note: 'Blocked roadside drain near Manigram school gate causing rainwater overflow.',
        location: { area: 'Near School Gate' },
        history: [
          'Merged report #3 • Multiple residents reported this overflowing drain',
          'In progress • Assigned to Ward 5 field team',
          'Reported • Blocked roadside drain near Manigram school gate.',
        ],
      },
      {
        id: 'CMP-1020',
        name: 'Ward 5',
        ward: 5,
        type: 'Water Supply',
        status: 'In progress',
        channel: 'voice-recording',
        priority: 'High',
        reportCount: 2,
        note: 'Low drinking water pipeline pressure during morning hours at Shanti Tole.',
        location: { area: 'Shanti Tole' },
        history: [
          'Merged report #2 • Another household reported low pressure',
          'In progress • Water committee inspecting supply valve',
          'Reported • Low drinking water pipeline pressure at Shanti Tole.',
        ],
      },
      {
        id: 'CMP-1022',
        name: 'Ward 5',
        ward: 5,
        type: 'Streetlight',
        status: 'Reported',
        channel: 'web',
        priority: 'Medium',
        reportCount: 1,
        note: 'Three streetlights out along the evening market footpath.',
        location: { area: 'Near Manigram Market' },
        history: ['Reported • Three streetlights out along the evening market footpath.'],
      },
    ],
    smsInbox: [
      {
        id: 'SMS-INIT-1',
        from: '55555',
        to: DEFAULT_CALLER_PHONE,
        title: 'Nagar Sathi Ready',
        category: 'welcome',
        body: 'Welcome to Tilottama Ward 5 IVR (55555).',
        points: [
          'Dial 55555 and press CALL to start',
          'Press 2 to choose category, ward & record your problem (max 35s)',
          'Press * to check live Ward authority events & their status',
          'Demo IDs: 2041 (Allowance), 10245 (Birth), 1019 (Drainage) • PIN: 1234',
        ],
        refId: 'SS-2041',
        timestamp: '2026-12-27T04:00:00.000Z',
      },
    ],
    activeCall: {
      active: false,
      mode: 'keypad',
      step: 'idle',
      caller: DEFAULT_CALLER_PHONE,
      updatedAt: null,
    },
  };
}
