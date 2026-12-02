import {createContext, useContext} from 'react';
import type {ActiveScreen} from '../../types/index.ts';
import type {TutorialAction, TutorialPanel, TutorialStep} from './tutorialRegistry.ts';

export interface TutorialScene {
  screen: ActiveScreen;
  panel?: TutorialPanel;
  calendarOffset: number;
  stepId?: TutorialStep['id'];
}

export const TutorialSceneContext = createContext<TutorialScene | null>(null);
export const useTutorialScene = () => useContext(TutorialSceneContext);

export function tutorialActionScene(action: TutorialAction, step: TutorialStep, calendarOffset: number): TutorialScene {
  const here = {screen:step.screen, calendarOffset};
  switch (action) {
    case 'go-home': return {...here,screen:'beranda'};
    case 'open-pets': return {...here,screen:'pet_saya'};
    case 'open-add': return {...here,panel:'add'};
    case 'open-detail': return {...here,panel:'detail'};
    case 'open-care': return {...here,panel:'care'};
    case 'open-bulk': return {...here,panel:'bulk'};
    case 'open-plan': return {...here,panel:'plan'};
    case 'open-schedule': return {...here,screen:'jadwal'};
    case 'open-calendar': return {...here,panel:'calendar'};
    case 'open-schedule-editor': return {...here,panel:'schedule-editor'};
    case 'previous-week': return {...here,calendarOffset:calendarOffset-7};
    case 'select-calendar-day': return {...here,calendarOffset:calendarOffset+1};
    case 'open-notifications': return {...here,panel:'notifications'};
    case 'open-weather': return {...here,panel:'weather'};
    case 'open-location': return {...here,panel:'location'};
    case 'open-chat': return {...here,screen:'chat_ai'};
    case 'open-history': return {...here,screen:'chat_history'};
    case 'open-photo': return {...here,panel:'chat-photo'};
    case 'open-profile': return {...here,screen:'pengaturan'};
    case 'open-install-help': return {...here,panel:'install-app'};
    case 'open-push-devices': return {...here,panel:'push-devices'};
  }
}
