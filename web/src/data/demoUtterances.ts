import { PromptKey } from '@/lib/prompts';

export interface DemoUtterance {
  id: string;
  category: 'normal' | 'mixed' | 'noisy';
  labelKey: PromptKey;
  transcript: string;
  language: 'mr' | 'hi' | 'en' | 'mixed';
}

export const DEMO_UTTERANCES: readonly DemoUtterance[] = [
  {
    id: 'demo-normal',
    category: 'normal',
    labelKey: 'ui.demoNormal',
    transcript: 'आज सविता ताईंच्या घरी भेट दिली. बाळ ३ महिने आहे. लसीकरण — पेंटा लस द्यायची आहे. पुढची भेट मंगळवार.',
    language: 'mr',
  },
  {
    id: 'demo-mixed',
    category: 'mixed',
    labelKey: 'ui.demoMixed',
    transcript:
      'आज Savita tai के घर गई, baby 3 months old, vaccination kiya — pentavalent vaccine, next visit Tuesday.',
    language: 'mixed',
  },
  {
    id: 'demo-noisy',
    category: 'noisy',
    labelKey: 'ui.demoNoisy',
    transcript: 'अं... मीना ताई... अं... गरोदर तपासणी... पुढची भेट उद्या...',
    language: 'mr',
  },
];
