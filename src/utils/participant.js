export function getParticipantId() {
    const KEY = "participant_id";
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = (crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
      localStorage.setItem(KEY, id);
    }
    return id;
  }
  