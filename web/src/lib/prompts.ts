export type PromptLanguage = 'mr' | 'hi' | 'en';

export type PromptParams = Record<string, string | number | null | undefined>;

export const PROMPTS = {
  greeting: {
    mr: 'नमस्कार! आजची भेट सांगा.',
    hi: 'नमस्ते! आज की विजिट बताइए।',
    en: "Hello! Tell me about today's visit.",
  },
  askName: {
    mr: 'लाभार्थीचे नाव काय आहे?',
    hi: 'लाभार्थी का नाम क्या है?',
    en: "What is the beneficiary's name?",
  },
  askVisitType: {
    mr: 'ही भेट कशासाठी आहे?',
    hi: 'यह विजिट किस बारे में है?',
    en: 'What is this visit type?',
  },
  askNextVisitDate: {
    mr: 'पुढची भेट कधी आहे?',
    hi: 'अगली विजिट कब है?',
    en: 'When is the next visit?',
  },
  askVaccineDue: {
    mr: 'कोणती लस देय आहे?',
    hi: 'कौन सा टीका बाकी है?',
    en: 'Which vaccine is due?',
  },
  askAge: {
    mr: 'बाळाचे वय किती महिने आहे?',
    hi: 'बच्चे की उम्र कितने महीने है?',
    en: "What is the child's age in months?",
  },
  askWhichField: {
    mr: 'कोणती माहिती बदलायची आहे?',
    hi: 'कौन सी जानकारी बदलनी है?',
    en: 'Which field would you like to change?',
  },
  confirmQuestion: {
    mr: 'बरोबर आहे का?',
    hi: 'क्या यह सही है?',
    en: 'Is this correct?',
  },
  saved: {
    mr: 'जतन केले.',
    hi: 'सेव हो गया।',
    en: 'Saved.',
  },
  cancelled: {
    mr: 'रद्द केले.',
    hi: 'रद्द किया गया।',
    en: 'Cancelled.',
  },
  retrySpeech: {
    mr: 'आवाज स्पष्ट आला नाही. कृपया पुन्हा सांगा.',
    hi: 'आवाज़ साफ नहीं आई। कृपया फिर से बताइए।',
    en: 'Speech was not clear. Please say that again.',
  },
  noSpeechReprompt: {
    mr: 'आवाज ऐकू आला नाही. कृपया पुन्हा बोला.',
    hi: 'आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए।',
    en: 'No speech detected. Please speak again.',
  },
  referralWarning: {
    mr: 'धोक्याचे लक्षण आढळले. कृपया ANM किंवा PHC कडे पाठवा.',
    hi: 'खतरे का लक्षण मिला है। कृपया ANM या PHC को रेफर करें।',
    en: 'Danger sign detected. Please refer to ANM or PHC.',
  },
  confirmName: {
    mr: 'तुम्ही {name} म्हणालात का?',
    hi: 'क्या आपने {name} कहा?',
    en: 'Did you say {name}?',
  },
  readBackAge: {
    mr: 'बाळ {age} महिने',
    hi: 'बच्चा {age} महीने',
    en: 'child {age} months',
  },
  readBackVaccine: {
    mr: '{vaccine} देय',
    hi: '{vaccine} बाकी',
    en: '{vaccine} due',
  },
  readBackNextVisit: {
    mr: 'पुढची भेट {date}',
    hi: 'अगली विजिट {date}',
    en: 'next visit {date}',
  },
  visitType_pregnancy_checkup: {
    mr: 'गरोदर तपासणी',
    hi: 'गर्भवती जांच',
    en: 'pregnancy checkup',
  },
  visitType_newborn_visit: {
    mr: 'नवजात शिशु भेट',
    hi: 'नवजात शिशु विजिट',
    en: 'newborn visit',
  },
  visitType_vaccination_followup: {
    mr: 'लसीकरण',
    hi: 'टीकाकरण',
    en: 'vaccination followup',
  },
  'error.sttUnavailable': {
    mr: 'आवाज सेवा उपलब्ध नाही. कृपया पुन्हा प्रयत्न करा किंवा बटणे वापरा.',
    hi: 'वॉइस सेवा उपलब्ध नहीं है। कृपया फिर से कोशिश करें या बटन चुनें।',
    en: 'Speech service is unavailable. Please retry or use tap buttons.',
  },
  'error.audioTooLarge': {
    mr: 'रेकॉर्डिंग खूप मोठी आहे. कृपया छोटे बोला.',
    hi: 'रिकॉर्डिंग बहुत बड़ी है। कृपया छोटा बोलें।',
    en: 'Recording is too large. Please keep it shorter.',
  },
  'error.badAudio': {
    mr: 'आवाज फाइल वाचता आली नाही. कृपया पुन्हा बोला.',
    hi: 'ऑडियो फाइल पढ़ी नहीं जा सकी। कृपया फिर से बोलें।',
    en: 'Could not read audio. Please speak again.',
  },
  'error.audioTooLong': {
    mr: 'रेकॉर्डिंग ६० सेकंदांपेक्षा मोठी आहे. कृपया छोटे बोला.',
    hi: 'रिकॉर्डिंग 60 सेकंड से लंबी है। कृपया छोटा बोलें।',
    en: 'Recording exceeds 60 seconds. Please keep it shorter.',
  },
  'error.micPermissionDenied': {
    mr: 'मायक्रोफोनची परवानगी नाही. ब्राउझर सेटिंगमध्ये परवानगी द्या किंवा डेमो मोड वापरा.',
    hi: 'माइक्रोफोन की अनुमति नहीं है। ब्राउज़र सेटिंग में अनुमति दें या डेमो मोड चुनें।',
    en: 'Microphone permission denied. Allow mic in browser settings or use Demo mode.',
  },
  'error.micUnsupported': {
    mr: 'हा ब्राउझर रेकॉर्डिंगला सपोर्ट करत नाही. कृपया डेमो मोड किंवा बटणे वापरा.',
    hi: 'यह ब्राउज़र रिकॉर्डिंग को सपोर्ट नहीं करता। कृपया डेमो मोड या बटन चुनें।',
    en: 'This browser does not support recording. Please use Demo mode or tap buttons.',
  },
  'error.recordingFailed': {
    mr: 'रेकॉर्डिंग अयशस्वी झाले. कृपया पुन्हा प्रयत्न करा.',
    hi: 'रिकॉर्डिंग विफल हुई। कृपया फिर से कोशिश करें।',
    en: 'Recording failed. Please try again.',
  },
  'error.saveFailed': {
    mr: 'नोंद जतन करता आली नाही. कृपया पुन्हा प्रयत्न करा.',
    hi: 'रिकॉर्ड सेव नहीं हो सका। कृपया फिर से कोशिश करें।',
    en: 'Could not save record. Please try again.',
  },
  'ui.appTitle': {
    mr: 'आशा साथी',
    hi: 'आशा साथी',
    en: 'Asha Saathi',
  },
  'ui.syntheticBanner': {
    mr: 'फक्त चाचणीसाठी काल्पनिक माहिती वापरा. खरी रुग्ण माहिती वापरू नका.',
    hi: 'केवल परीक्षण के लिए काल्पनिक डेटा उपयोग करें। असली मरीज डेटा न डालें।',
    en: 'Synthetic test data only. Do not enter real patient information.',
  },
  'ui.micStart': {
    mr: 'बोला (माइक)',
    hi: 'बोलें (माइक)',
    en: 'Speak (Mic)',
  },
  'ui.micStop': {
    mr: 'थांबवा',
    hi: 'रोकें',
    en: 'Stop',
  },
  'ui.replay': {
    mr: 'पुन्हा ऐका',
    hi: 'फिर से सुनें',
    en: 'Replay',
  },
  'ui.yes': {
    mr: 'होय (जतन करा)',
    hi: 'हाँ (सेव करें)',
    en: 'Yes (Save)',
  },
  'ui.no': {
    mr: 'नाही (रद्द करा)',
    hi: 'नहीं (रद्द करें)',
    en: 'No (Cancel)',
  },
  'ui.transcriptLabel': {
    mr: 'तुम्ही म्हणालात',
    hi: 'आपने कहा',
    en: 'You said',
  },
  'ui.processing': {
    mr: 'प्रक्रिया सुरू आहे...',
    hi: 'प्रोसेस हो रहा है...',
    en: 'Processing...',
  },
  'ui.extractedTitle': {
    mr: 'नोंद तपशील',
    hi: 'विजिट विवरण',
    en: 'Visit Details',
  },
  'ui.savedTitle': {
    mr: 'जतन केलेल्या भेटी',
    hi: 'सेव की गई विजिट',
    en: 'Saved Visits',
  },
  'ui.noSavedRecords': {
    mr: 'अद्याप कोणतीही नोंद नाही.',
    hi: 'अभी कोई रिकॉर्ड नहीं है।',
    en: 'No saved visits yet.',
  },
  'ui.fieldName': {
    mr: 'नाव',
    hi: 'नाम',
    en: 'Name',
  },
  'ui.fieldVisitType': {
    mr: 'भेट प्रकार',
    hi: 'विजिट प्रकार',
    en: 'Visit Type',
  },
  'ui.fieldAge': {
    mr: 'बाळाचे वय',
    hi: 'बच्चे की उम्र',
    en: 'Child Age',
  },
  'ui.fieldTopic': {
    mr: 'विषय',
    hi: 'विषय',
    en: 'Topic',
  },
  'ui.fieldVaccine': {
    mr: 'देय लस',
    hi: 'बाकी टीका',
    en: 'Vaccine Due',
  },
  'ui.fieldNextVisit': {
    mr: 'पुढची भेट',
    hi: 'अगली विजिट',
    en: 'Next Visit',
  },
  'ui.referralBadge': {
    mr: 'धोक्याचे लक्षण - पाठवा',
    hi: 'खतरे का लक्षण - रेफर करें',
    en: 'Danger Sign - Refer',
  },
  'ui.demoToggle': {
    mr: 'डेमो मोड (माइक शिवाय)',
    hi: 'डेमो मोड (बिना माइक)',
    en: 'Demo Mode (No Mic)',
  },
  'ui.demoNormal': {
    mr: 'सामान्य मराठी नमुना',
    hi: 'सामान्य मराठी नमूना',
    en: 'Normal Marathi Sample',
  },
  'ui.demoMixed': {
    mr: 'मिश्र भाषा नमुना',
    hi: 'मिश्रित भाषा नमूना',
    en: 'Mixed Language Sample',
  },
  'ui.demoNoisy': {
    mr: 'अस्पष्ट आवाज नमुना',
    hi: 'शोर वाला नमूना',
    en: 'Noisy Speech Sample',
  },
  'ui.exportCsv': {
    mr: 'CSV डाउनलोड करा',
    hi: 'CSV डाउनलोड करें',
    en: 'Download CSV',
  },
  'ui.deleteRecord': {
    mr: 'हटवा',
    hi: 'हटाएं',
    en: 'Delete',
  },
  'ui.deleteConfirm': {
    mr: 'ही नोंद हटवायची आहे का?',
    hi: 'क्या आप यह रिकॉर्ड हटाना चाहते हैं?',
    en: 'Delete this record?',
  },
  'ui.confirmDelete': {
    mr: 'होय, हटवा',
    hi: 'हाँ, हटाएं',
    en: 'Yes, Delete',
  },
  'ui.cancelDelete': {
    mr: 'रद्द करा',
    hi: 'रद्द करें',
    en: 'Cancel',
  },
  'ui.offlineBadge': {
    mr: 'ऑफलाइन जतन केले — ऑनलाइन झाल्यावर सिंक होईल',
    hi: 'ऑफलाइन सेव किया — ऑनलाइन होने पर सिंक होगा',
    en: 'Saved offline — will sync when online',
  },
  'ui.syncing': {
    mr: 'सिंक करत आहे...',
    hi: 'सिंक हो रहा है...',
    en: 'Syncing...',
  },
  'ui.queryMode': {
    mr: 'प्रश्न विचारा',
    hi: 'सवाल पूछें',
    en: 'Ask a Question',
  },
  'ui.queryHint': {
    mr: 'उदा: आजच्या किती भेटी झाल्या?',
    hi: 'जैसे: आज कितनी विजिट हुईं?',
    en: 'e.g. How many visits did I do today?',
  },
  'ui.queryAnswer': {
    mr: 'उत्तर',
    hi: 'जवाब',
    en: 'Answer',
  },
  'ui.viewRecords': {
    mr: 'सर्व नोंदी पहा',
    hi: 'सभी रिकॉर्ड देखें',
    en: 'View All Records',
  },
  'ui.backToHome': {
    mr: 'मुख्य पानावर जा',
    hi: 'मुख्य पेज पर जाएं',
    en: 'Back to Home',
  },
  'ui.page': {
    mr: 'पान',
    hi: 'पेज',
    en: 'Page',
  },
  'ui.prevPage': {
    mr: 'मागे',
    hi: 'पीछे',
    en: 'Previous',
  },
  'ui.nextPage': {
    mr: 'पुढे',
    hi: 'आगे',
    en: 'Next',
  },
  'ui.loadingRecords': {
    mr: 'नोंदी लोड करत आहे...',
    hi: 'रिकॉर्ड लोड हो रहे हैं...',
    en: 'Loading records...',
  },
  'ui.deleteSuccess': {
    mr: 'नोंद हटवली.',
    hi: 'रिकॉर्ड हटाया गया।',
    en: 'Record deleted.',
  },
  'error.deleteFailed': {
    mr: 'नोंद हटवता आली नाही.',
    hi: 'रिकॉर्ड हटाया नहीं जा सका।',
    en: 'Could not delete record.',
  },
  'error.queryFailed': {
    mr: 'प्रश्न समजला नाही. कृपया वेगळ्या शब्दांत विचारा.',
    hi: 'सवाल समझ नहीं आया। कृपया अलग शब्दों में पूछें।',
    en: 'Could not understand the query. Please try different words.',
  },
  'error.appCrash': {
    mr: 'काहीतरी चुकले. कृपया पृष्ठ रीफ्रेश करा.',
    hi: 'कुछ गलत हो गया। कृपया पेज रीफ्रेश करें।',
    en: 'Something went wrong. Please refresh the page.',
  },
  'ui.refresh': {
    mr: 'पुन्हा लोड करा',
    hi: 'रिफ्रेश करें',
    en: 'Refresh',
  },
} as const;

export type PromptKey = keyof typeof PROMPTS;

export function formatPrompt(
  key: PromptKey,
  lang: PromptLanguage,
  params: PromptParams = {}
): string {
  const template: string = PROMPTS[key][lang];
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const val = params[name];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export interface ReadBackRecordInput {
  beneficiaryName?: string | null;
  visitType?: 'pregnancy_checkup' | 'newborn_visit' | 'vaccination_followup' | null;
  childAgeMonths?: number | null;
  vaccineDue?: string | null;
  nextVisitDate?: string | null;
}

const WEEKDAY_NAMES: Record<PromptLanguage, readonly string[]> = {
  mr: ['रविवार', 'सोमवार', 'मंगळवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

export function formatSpokenDate(isoDate: string, lang: PromptLanguage): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const weekday = WEEKDAY_NAMES[lang][parsed.getUTCDay()];
  return weekday ? `${weekday}, ${isoDate}` : isoDate;
}

export function buildReadBack(record: ReadBackRecordInput, lang: PromptLanguage): string {
  const parts: string[] = [];

  if (record.beneficiaryName) {
    parts.push(record.beneficiaryName);
  }
  if (record.visitType) {
    const visitKey = `visitType_${record.visitType}` as PromptKey;
    parts.push(formatPrompt(visitKey, lang));
  }
  if (record.childAgeMonths !== null && record.childAgeMonths !== undefined) {
    parts.push(formatPrompt('readBackAge', lang, { age: record.childAgeMonths }));
  }
  if (record.vaccineDue) {
    parts.push(formatPrompt('readBackVaccine', lang, { vaccine: record.vaccineDue }));
  }
  if (record.nextVisitDate) {
    parts.push(
      formatPrompt('readBackNextVisit', lang, {
        date: formatSpokenDate(record.nextVisitDate, lang),
      })
    );
  }

  const summary = parts.join(', ');
  const question = formatPrompt('confirmQuestion', lang);
  return summary ? `${summary}. ${question}` : question;
}
