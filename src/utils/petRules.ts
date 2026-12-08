import { getCareActions } from '../data/care.ts';
import type { PetState, PetType, ChatConversation } from '../types/index.ts';
import { getSpecies } from '../data/species.ts';

export const INITIAL_PETS: Record<PetType, PetState> = {
  tunas: {
    type: 'tunas',
    variety: 'sorgum',
    name: 'Sorgum',
    species: 'Tanaman sorgum',
    stat1Name: 'Nutrisi',
    stat1: 30,
    stat2Name: 'Air',
    stat2: 10,
    stat3Name: 'Senang',
    stat3: 25,
    speech: 'Periksa kelembapan tanah sebelum menyiram.',
    isHungryOrThirsty: true,
  },
  koki: {
    type: 'koki',
    variety: 'lele',
    name: 'Lele',
    species: 'Ikan lele',
    stat1Name: 'Pakan',
    stat1: 15,
    stat2Name: 'Air',
    stat2: 40,
    stat3Name: 'Senang',
    stat3: 30,
    speech: 'Periksa pakan dan kualitas air kolam.',
    isHungryOrThirsty: true,
  },
  kuning: {
    type: 'kuning',
    variety: 'petelur',
    name: 'Ayam petelur',
    species: 'Ayam petelur',
    stat1Name: 'Kenyang',
    stat1: 15,
    stat2Name: 'Kandang',
    stat2: 40,
    stat3Name: 'Senang',
    stat3: 30,
    speech: 'Pastikan pakan, air minum, dan kandang terjaga.',
    isHungryOrThirsty: true,
  },
  ternak: {
    type: 'ternak', variety: '', name: 'Hewan Ternak', species: 'Hewan Ternak',
    stat1Name: 'Pakan', stat1: 15, stat2Name: 'Kandang', stat2: 40, stat3Name: 'Senang', stat3: 30,
    speech: 'Periksa pakan, air minum, dan kandang.', isHungryOrThirsty: true,
  },
};

export function calculateMood(pet: PetState): 'sad' | 'happy' {
  // If primary survival stat is low (<= 25%), the pet is sad and needs help
  if (pet.stat1 <= 25 || pet.stat2 <= 25 || pet.stat3 <= 30) {
    return 'sad';
  }
  return 'happy';
}

export function performCareAction(
  pet: PetState,
  actionSlot: 'action1' | 'action2' | 'action3'
): { updatedPet: PetState; feedbackText: string } {
  const configured = getSpecies(pet.type, pet.variety).careActions;
  if (configured) {
    const action = getCareActions(pet.type, pet.variety).find(item => item.slot === actionSlot);
    if (!action) return { updatedPet: pet, feedbackText: 'Tindakan ini sudah tidak tersedia.' };
    const updated = { ...pet };
    for (const key of ['stat1','stat2','stat3'] as const) updated[key] = Math.min(100, updated[key] + (action.effects?.[key] ?? 0));
    updated.speech = `${action.label} tercatat. ${action.description}`;
    updated.isHungryOrThirsty = calculateMood(updated) === 'sad';
    return { updatedPet: updated, feedbackText: `${action.label} tercatat.` };
  }
  const updated: PetState = { ...pet };
  let feedbackText = '';

  if (pet.type === 'tunas') {
    const plantLabel = getSpecies('tunas', pet.variety).label.toLowerCase();
    if (actionSlot === 'action1') {
      // Siram
      updated.stat2 = Math.min(100, updated.stat2 + 30);
      updated.stat3 = Math.min(100, updated.stat3 + 15);
      feedbackText = `Penyiraman ${plantLabel} tercatat.`;
      updated.speech = `Penyiraman ${plantLabel} tercatat. Cek tanah sebelum menyiram lagi.`;
    } else if (actionSlot === 'action2') {
      // Pupuk
      updated.stat1 = Math.min(100, updated.stat1 + 35);
      updated.stat3 = Math.min(100, updated.stat3 + 20);
      feedbackText = `Pemupukan ${plantLabel} tercatat.`;
      updated.speech = `Pemupukan ${plantLabel} tercatat. Ikuti dosis sesuai jenis pupuk.`;
    } else {
      // Sinar Matahari
      updated.stat3 = Math.min(100, updated.stat3 + 30);
      updated.stat1 = Math.min(100, updated.stat1 + 10);
      feedbackText = `Pemeriksaan cahaya ${plantLabel} tercatat.`;
      updated.speech = `Pemeriksaan cahaya ${plantLabel} tercatat.`;
    }
  } else if (pet.type === 'koki') {
    if (actionSlot === 'action1') {
      // Beri Makan
      updated.stat1 = Math.min(100, updated.stat1 + 35);
      updated.stat3 = Math.min(100, updated.stat3 + 20);
      feedbackText = 'Pemberian pakan ikan tercatat.';
      updated.speech = 'Pakan tercatat. Amati apakah pakan habis dalam beberapa menit.';
    } else if (actionSlot === 'action2') {
      // Ganti Air
      updated.stat2 = Math.min(100, updated.stat2 + 30);
      updated.stat3 = Math.min(100, updated.stat3 + 15);
      feedbackText = 'Pergantian air kolam tercatat.';
      updated.speech = 'Pergantian air tercatat. Lakukan bertahap.';
    } else {
      // Kuras Air
      updated.stat2 = Math.min(100, updated.stat2 + 40);
      updated.stat3 = Math.min(100, updated.stat3 + 25);
      feedbackText = 'Pembersihan kolam tercatat.';
      updated.speech = 'Pembersihan kolam tercatat.';
    }
  } else {
    // Si Kuning
    if (actionSlot === 'action1') {
      // Beri Makan
      updated.stat1 = Math.min(100, updated.stat1 + 35);
      updated.stat3 = Math.min(100, updated.stat3 + 20);
      feedbackText = 'Pemberian pakan ayam tercatat.';
      updated.speech = 'Pakan tercatat. Gunakan ransum sesuai umur ayam.';
    } else if (actionSlot === 'action2') {
      // Beri Minum
      updated.stat3 = Math.min(100, updated.stat3 + 20);
      updated.stat1 = Math.min(100, updated.stat1 + 10);
      feedbackText = 'Pengisian air minum tercatat.';
      updated.speech = 'Air minum tercatat. Pastikan wadah tetap bersih.';
    } else {
      // Bersihkan
      updated.stat2 = Math.min(100, updated.stat2 + 35);
      updated.stat3 = Math.min(100, updated.stat3 + 25);
      feedbackText = 'Pembersihan kandang tercatat.';
      updated.speech = 'Pembersihan kandang tercatat. Jaga alas tetap kering.';
    }
  }

  updated.isHungryOrThirsty = calculateMood(updated) === 'sad';
  return { updatedPet: updated, feedbackText };
}

export function searchConversations(conversations: ChatConversation[], query: string): ChatConversation[] {
  const q = query.trim().toLowerCase();
  if (!q) return conversations;
  return conversations.filter(
    (c) =>
      c.title.toLowerCase().includes(q) ||
      c.snippet.toLowerCase().includes(q) ||
      c.messages.some((m) => m.text.toLowerCase().includes(q))
  );
}
