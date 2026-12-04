import {createContext, useContext} from 'react';
import type {ActiveScreen} from '../../types/index.ts';
import type {CultivationDemoView, TutorialAction, TutorialPanel, TutorialStep} from './tutorialRegistry.ts';

export interface TutorialScene {
  screen: ActiveScreen;
  panel?: TutorialPanel;
  calendarOffset: number;
  stepId?: TutorialStep['id'];
  cultivationView?: CultivationDemoView;
  archivedList?: boolean;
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
    case 'open-edit-pet': return {...here,panel:'edit-pet'};
    case 'open-archive-pet': return {...here,panel:'archive-pet'};
    case 'open-archived-list': return {...here,archivedList:true};
    case 'open-archived-pet': return {...here,panel:'archived-pet',archivedList:true};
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
    case 'open-journal': return {...here,screen:'jurnal'};
    case 'open-journey': return {...here,screen:'rank_petani'};
    case 'open-profile-editor': return {...here,screen:'edit_profile'};
    case 'open-cultivation': return {...here,screen:'tutorial_budidaya',cultivationView:'library'};
    case 'advance-cultivation': return here;
    case 'open-photo': return {...here,panel:'chat-photo'};
    case 'open-profile': return {...here,screen:'pengaturan'};
    case 'open-install-help': return {...here,panel:'install-app'};
    case 'open-push-devices': return {...here,panel:'push-devices'};
  }
}
