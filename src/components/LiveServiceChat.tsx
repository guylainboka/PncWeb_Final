import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePnc } from '../context/PncContext';
import type { ChatChannelId, SicsPlatformInstitution } from '../types/pnc';

interface ChannelDef {
  id: ChatChannelId;
  label: string;
  tag: string;
  icon: string;
  participants: SicsPlatformInstitution[];
}

const CHANNELS: ChannelDef[] = [
  {
    id: 'conjoint',
    label: 'Salle Conjointe',
    tag: 'PNC · DGM · ANR',
    icon: 'groups',
    participants: ['PNC', 'DGM', 'ANR', 'SICS_ADMIN'],
  },
  {
    id: 'pnc_dgm',
    label: 'PNC ↔ DGM',
    tag: 'Frontières & Interceptions',
    icon: 'flight_takeoff',
    participants: ['PNC', 'DGM', 'SICS_ADMIN'],
  },
  {
    id: 'pnc_anr',
    label: 'PNC ↔ ANR',
    tag: 'Renseignement & Urgences',
    icon: 'shield_lock',
    participants: ['PNC', 'ANR', 'SICS_ADMIN'],
  },
  {
    id: 'dgm_anr',
    label: 'DGM ↔ ANR',
    tag: 'Coordination Postes',
    icon: 'sync_alt',
    participants: ['DGM', 'ANR', 'SICS_ADMIN'],
  },
  {
    id: 'supervision',
    label: 'Supervision SICS ADMIN',
    tag: 'Commandement Maître',
    icon: 'hub',
    participants: ['PNC', 'DGM', 'ANR', 'SICS_ADMIN'],
  },
];

const DRC_LOCATIONS = [
  { label: 'Kinshasa — Gombe (Centre PNC)', lat: -4.3039, lng: 15.3081 },
  { label: 'Kinshasa — Aéroport N’Djili (DGM)', lat: -4.3858, lng: 15.4446 },
  { label: 'Lubumbashi — Kasumbalesa (Frontière)', lat: -12.2647, lng: 27.8047 },
  { label: 'Goma — Grande Barrière', lat: -1.6788, lng: 29.2285 },
  { label: 'Matadi — Lufu (Kongo-Central)', lat: -5.5425, lng: 13.7336 },
];

export const LiveServiceChat: React.FC = () => {
  const {
    portalMode,
    currentUser,
    interServiceMessages,
    sendInterServiceMessage,
    snicsInvestigations,
    snicsDossiers,
    suspectTracks,
    reports,
  } = usePnc();

  const myInstitution: SicsPlatformInstitution =
    portalMode === 'dgm'
      ? 'DGM'
      : portalMode === 'anr'
      ? 'ANR'
      : portalMode === 'super_admin'
      ? 'SICS_ADMIN'
      : 'PNC';

  const visibleChannels = useMemo(
    () =>
      CHANNELS.filter(
        (c) => portalMode === 'super_admin' || c.participants.includes(myInstitution)
      ),
    [portalMode, myInstitution]
  );

  const [activeChannel, setActiveChannel] = useState<ChatChannelId>(
    portalMode === 'dgm'
      ? 'pnc_dgm'
      : portalMode === 'anr'
      ? 'pnc_anr'
      : portalMode === 'super_admin'
      ? 'supervision'
      : 'conjoint'
  );
  const [textInput, setTextInput] = useState('');
  const [channelSearch, setChannelSearch] = useState('');

  // File / Dossier Transfer Drawer
  const [showTransferMenu, setShowTransferMenu] = useState(false);

  // Location Picker Drawer
  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  // Audio Voice Note Recorder
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Live Audio Call Modal
  const [inCall, setInCall] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [callSpeaker, setCallSpeaker] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);
  const callTimerRef = useRef<number | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const currentChannelMeta =
    visibleChannels.find((c) => c.id === activeChannel) ?? visibleChannels[0];

  const channelMessages = useMemo(
    () => interServiceMessages.filter((m) => m.channelId === currentChannelMeta.id),
    [interServiceMessages, currentChannelMeta.id]
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelMessages.length, currentChannelMeta.id]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (callTimerRef.current) window.clearInterval(callTimerRef.current);
    };
  }, []);

  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    await sendInterServiceMessage({
      channelId: currentChannelMeta.id,
      kind: 'text',
      text: textInput.trim(),
    });
    setTextInput('');
  };

  const handleStartVoiceRecord = async () => {
    if (isRecording) {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      setIsRecording(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        await sendInterServiceMessage({
          channelId: currentChannelMeta.id,
          kind: 'audio',
          text: `Note vocale (${formatTimer(recordSeconds)})`,
          audioDurationSec: Math.max(1, recordSeconds),
        });
      }
      setRecordSeconds(0);
      return;
    }

    setRecordSeconds(0);
    setIsRecording(true);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          stream.getTracks().forEach((t) => t.stop());
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
            void sendInterServiceMessage({
              channelId: currentChannelMeta.id,
              kind: 'audio',
              text: `Message vocal (${formatTimer(Math.max(1, recordSeconds))})`,
              audioDataUrl: dataUrl,
              audioDurationSec: Math.max(1, recordSeconds),
            });
          };
          reader.readAsDataURL(blob);
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
      }
    } catch {
      mediaRecorderRef.current = null;
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await sendInterServiceMessage({
      channelId: currentChannelMeta.id,
      kind: 'file',
      text: `Transfert fichier : ${file.name} (${Math.max(1, Math.round(file.size / 1024))} Ko)`,
      fileName: file.name,
      fileRef: `FILE-${Date.now().toString().slice(-5)}`,
    });
    setShowTransferMenu(false);
    e.target.value = '';
  };

  const handleTransferRef = async (refCode: string, label: string) => {
    await sendInterServiceMessage({
      channelId: currentChannelMeta.id,
      kind: 'file',
      text: label,
      fileName: label,
      fileRef: refCode,
    });
    setShowTransferMenu(false);
  };

  const handleShareCurrentGps = () => {
    setLocError(null);
    if (!navigator.geolocation) {
      setLocError('Géolocalisation indisponible.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void sendInterServiceMessage({
          channelId: currentChannelMeta.id,
          kind: 'location',
          text: `Position partagée (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          locationLabel: `${myInstitution} — Position en direct`,
        });
        setShowLocationMenu(false);
      },
      () => {
        setLocError('Autorisation GPS refusée. Choisissez un point fixe ci-dessous.');
      },
      { timeout: 6000 }
    );
  };

  const handleSharePresetLocation = async (loc: (typeof DRC_LOCATIONS)[number]) => {
    await sendInterServiceMessage({
      channelId: currentChannelMeta.id,
      kind: 'location',
      text: `Position : ${loc.label}`,
      latitude: loc.lat,
      longitude: loc.lng,
      locationLabel: loc.label,
    });
    setShowLocationMenu(false);
  };

  const handleStartAudioCall = () => {
    setInCall(true);
    setCallMuted(false);
    setCallSeconds(0);
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);
    callTimerRef.current = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
  };

  const handleEndAudioCall = async () => {
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);
    const duration = formatTimer(callSeconds);
    setInCall(false);
    setCallSeconds(0);
    await sendInterServiceMessage({
      channelId: currentChannelMeta.id,
      kind: 'call_log',
      text: `Appel audio sécurisé terminé · Durée ${duration}`,
      audioDurationSec: callSeconds,
    });
  };

  const transferableRecords = useMemo(() => {
    const items: Array<{ ref: string; label: string }> = [];
    for (const r of reports.slice(0, 4)) {
      items.push({ ref: r.reference, label: `${r.reference} — ${r.typeLabel}` });
    }
    for (const s of suspectTracks.slice(0, 4)) {
      items.push({ ref: s.reference, label: `${s.reference} — ${s.fullName} (${s.status})` });
    }
    for (const inv of snicsInvestigations.slice(0, 4)) {
      items.push({ ref: inv.dossierNumber, label: `${inv.dossierNumber} — ${inv.title}` });
    }
    if (portalMode === 'pnc' || portalMode === 'super_admin') {
      for (const d of snicsDossiers.slice(0, 3)) {
        items.push({
          ref: d.nationalFileNumber,
          label: `${d.nationalFileNumber} — ${d.lastName} ${d.firstName}`,
        });
      }
    }
    return items;
  }, [reports, suspectTracks, snicsInvestigations, snicsDossiers, portalMode]);

  const filteredChannels = visibleChannels.filter(
    (c) =>
      !channelSearch.trim() ||
      c.label.toLowerCase().includes(channelSearch.toLowerCase()) ||
      c.tag.toLowerCase().includes(channelSearch.toLowerCase())
  );

  const instColor = (inst: SicsPlatformInstitution) => {
    if (inst === 'DGM') return 'text-info';
    if (inst === 'ANR') return 'text-warning';
    if (inst === 'SICS_ADMIN') return 'text-sos-red';
    return 'text-light-primary';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col h-[calc(100vh-0px)]">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-3.5 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          {portalMode === 'dgm' && (
            <img
              src="/assets/aistudio/dgm-logo_4de68148.png"
              alt="DGM"
              className="h-9 w-auto object-contain bg-white rounded px-1.5 py-0.5 border border-light-outline-variant"
            />
          )}
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Communication Directe Interservices
          </h1>
        </div>
        <span className="font-label text-label-md text-light-primary">
          {myInstitution} · {currentUser?.displayName || 'Opérateur'}
        </span>
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 bg-light-surface-container-low">
        {/* Left Channels List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-light-surface-container-lowest border-r border-light-outline-variant flex flex-col min-h-0">
          <div className="p-3 border-b border-light-outline-variant">
            <input
              type="search"
              value={channelSearch}
              onChange={(e) => setChannelSearch(e.target.value)}
              placeholder="Rechercher un canal..."
              className="w-full min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-sm"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-light-outline-variant">
            {filteredChannels.map((ch) => {
              const chMsgs = interServiceMessages.filter((m) => m.channelId === ch.id);
              const last = chMsgs[chMsgs.length - 1];
              const isSelected = currentChannelMeta.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannel(ch.id)}
                  className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors ${
                    isSelected
                      ? 'bg-light-secondary-container/70'
                      : 'hover:bg-light-surface-container-low'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-brand-navy text-on-brand-navy'
                        : 'bg-light-surface-container-high text-light-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {ch.icon}
                    </span>
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-title-sm text-light-on-surface truncate">
                        {ch.label}
                      </span>
                      {last && (
                        <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums shrink-0">
                          {last.timestamp}
                        </span>
                      )}
                    </div>
                    <p className="font-label text-label-sm text-light-primary truncate">{ch.tag}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate mt-0.5">
                      {last ? `${last.senderInstitution}: ${last.text}` : 'Canal prêt'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right WhatsApp-Style Chat Window */}
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 relative">
          {/* Chat Header */}
          <div className="px-5 py-3 bg-light-surface-container-lowest border-b border-light-outline-variant flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-full bg-brand-navy text-on-brand-navy flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">
                  {currentChannelMeta.icon}
                </span>
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-title-md text-light-on-surface truncate">
                  {currentChannelMeta.label}
                </h2>
                <p className="font-label text-label-sm text-success truncate">
                  {currentChannelMeta.tag} · Temps réel actif
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleStartAudioCall}
                className="min-h-9 px-3.5 py-1.5 rounded-md bg-success text-white font-label text-label-md flex items-center gap-1.5 hover:opacity-95"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  call
                </span>
                <span>Appel audio</span>
              </button>
            </div>
          </div>

          {/* Live Audio Call Bar / Modal */}
          {inCall && (
            <div className="bg-brand-navy text-on-brand-navy px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-light-primary shrink-0">
              <div className="flex items-center gap-3">
                <span className="w-3 h-3 rounded-full bg-success animate-pulse" />
                <div>
                  <p className="font-headline text-title-sm">
                    Appel audio sécurisé — {currentChannelMeta.label}
                  </p>
                  <p className="font-mono text-label-sm text-light-inverse-primary tabular-nums">
                    {formatTimer(callSeconds)} · Canal chiffré
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCallMuted((v) => !v)}
                  className={`px-3 py-1.5 rounded-md font-label text-label-sm flex items-center gap-1 ${
                    callMuted ? 'bg-warning text-on-warning-container' : 'bg-white/15'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {callMuted ? 'mic_off' : 'mic'}
                  </span>
                  <span>{callMuted ? 'Muet' : 'Micro'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCallSpeaker((v) => !v)}
                  className="px-3 py-1.5 rounded-md bg-white/15 font-label text-label-sm flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {callSpeaker ? 'volume_up' : 'hearing'}
                  </span>
                  <span>HP</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleEndAudioCall()}
                  className="px-3.5 py-1.5 rounded-md bg-sos-red text-on-sos-red font-label text-label-sm flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">call_end</span>
                  <span>Raccrocher</span>
                </button>
              </div>
            </div>
          )}

          {/* Message Feed */}
          <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
            {channelMessages.length === 0 ? (
              <div className="my-auto text-center py-10 flex flex-col items-center gap-2 text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[36px]">forum</span>
                <p className="font-headline text-title-sm text-light-on-surface">
                  {currentChannelMeta.label}
                </p>
                <p className="font-body text-body-sm">
                  Messages, notes vocales, dossiers et localisations GPS apparaissent ici en direct.
                </p>
              </div>
            ) : (
              channelMessages.map((msg) => {
                const isMine = msg.senderInstitution === myInstitution;
                return (
                  <div
                    key={msg.id}
                    className={`max-w-[80%] sm:max-w-[70%] rounded-lg px-4 py-2.5 shadow-sm flex flex-col gap-1.5 ${
                      isMine
                        ? 'self-end bg-brand-navy text-on-brand-navy'
                        : 'self-start bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`font-label text-label-sm ${
                          isMine ? 'text-light-inverse-primary' : instColor(msg.senderInstitution)
                        }`}
                      >
                        {msg.senderInstitution} · {msg.senderName}
                      </span>
                    </div>

                    {msg.kind === 'audio' && (
                      <div className="flex flex-col gap-1.5">
                        {msg.audioDataUrl ? (
                          <audio controls src={msg.audioDataUrl} className="max-w-full h-9" />
                        ) : (
                          <div className="flex items-center gap-2 text-body-sm">
                            <span className="material-symbols-outlined text-[18px]">mic</span>
                            <span>{msg.text}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {msg.kind === 'file' && (
                      <div
                        className={`rounded-md p-2.5 border flex items-center gap-2.5 ${
                          isMine
                            ? 'bg-white/10 border-white/20'
                            : 'bg-light-surface-container-low border-light-outline-variant'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[22px] shrink-0">
                          description
                        </span>
                        <div className="min-w-0">
                          <p className="font-headline text-title-sm truncate">
                            {msg.fileName || msg.text}
                          </p>
                          {msg.fileRef && (
                            <p className="font-mono text-label-sm opacity-80">{msg.fileRef}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {msg.kind === 'location' && (
                      <div
                        className={`rounded-md p-2.5 border flex flex-col gap-1 ${
                          isMine
                            ? 'bg-white/10 border-white/20'
                            : 'bg-light-surface-container-low border-light-outline-variant'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-headline text-title-sm">
                          <span className="material-symbols-outlined text-[18px] text-sos-red">
                            location_on
                          </span>
                          <span>{msg.locationLabel || 'Position GPS transmise'}</span>
                        </div>
                        {typeof msg.latitude === 'number' && typeof msg.longitude === 'number' && (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${msg.latitude}&mlon=${msg.longitude}#map=16/${msg.latitude}/${msg.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-label-sm underline opacity-90"
                          >
                            {msg.latitude.toFixed(4)}, {msg.longitude.toFixed(4)} — Ouvrir carte
                          </a>
                        )}
                      </div>
                    )}

                    {msg.kind === 'call_log' && (
                      <div className="flex items-center gap-2 text-body-sm">
                        <span className="material-symbols-outlined text-[18px] text-success">
                          call
                        </span>
                        <span>{msg.text}</span>
                      </div>
                    )}

                    {msg.kind === 'text' && (
                      <p className="font-body text-body-md whitespace-pre-wrap">{msg.text}</p>
                    )}

                    <div className="flex items-center justify-end gap-1.5 text-[11px] opacity-80 font-mono tabular-nums">
                      <span>{msg.timestamp}</span>
                      <span>✓✓</span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Popover: Transfer File / Dossier */}
          {showTransferMenu && (
            <div className="mx-4 mb-2 p-4 rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-headline text-title-sm text-light-on-surface">
                  Transférer un dossier ou fichier
                </span>
                <button
                  type="button"
                  onClick={() => setShowTransferMenu(false)}
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  Fermer
                </button>
              </div>
              <label className="px-3 py-2 rounded-md border border-dashed border-light-primary text-light-primary font-label text-label-sm cursor-pointer flex items-center gap-2 w-fit">
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                <span>Joindre un fichier local (PDF, Photo, PV...)</span>
                <input type="file" onChange={(e) => void handleFileUpload(e)} className="sr-only" />
              </label>
              {transferableRecords.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {transferableRecords.map((rec) => (
                    <button
                      key={rec.ref}
                      type="button"
                      onClick={() => void handleTransferRef(rec.ref, rec.label)}
                      className="text-left px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-body-sm truncate"
                    >
                      {rec.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Popover: Share GPS Location */}
          {showLocationMenu && (
            <div className="mx-4 mb-2 p-4 rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-headline text-title-sm text-light-on-surface">
                  Partager une localisation GPS
                </span>
                <button
                  type="button"
                  onClick={() => setShowLocationMenu(false)}
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  Fermer
                </button>
              </div>
              <button
                type="button"
                onClick={handleShareCurrentGps}
                className="w-fit px-3.5 py-2 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-md flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">my_location</span>
                <span>Envoyer ma position GPS actuelle</span>
              </button>
              {locError && <p className="text-body-sm text-sos-red">{locError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DRC_LOCATIONS.map((loc) => (
                  <button
                    key={loc.label}
                    type="button"
                    onClick={() => void handleSharePresetLocation(loc)}
                    className="text-left px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-body-sm truncate"
                  >
                    {loc.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Composer */}
          <form
            onSubmit={(e) => void handleSendText(e)}
            className="p-3.5 bg-light-surface-container-lowest border-t border-light-outline-variant flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              title="Transférer fichier ou dossier"
              onClick={() => {
                setShowTransferMenu((v) => !v);
                setShowLocationMenu(false);
              }}
              className="min-h-10 w-10 rounded-md border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center text-light-on-surface hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[20px]">attach_file</span>
            </button>

            <button
              type="button"
              title="Partager localisation GPS"
              onClick={() => {
                setShowLocationMenu((v) => !v);
                setShowTransferMenu(false);
              }}
              className="min-h-10 w-10 rounded-md border border-light-outline-variant bg-light-surface-container-low flex items-center justify-center text-light-on-surface hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-[20px]">location_on</span>
            </button>

            <button
              type="button"
              title={isRecording ? 'Arrêter et envoyer vocal' : 'Enregistrer note vocale'}
              onClick={() => void handleStartVoiceRecord()}
              className={`min-h-10 px-3 rounded-md border flex items-center gap-1.5 font-label text-label-sm ${
                isRecording
                  ? 'border-sos-red bg-sos-red text-on-sos-red'
                  : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">
                {isRecording ? 'stop' : 'mic'}
              </span>
              {isRecording && <span className="tabular-nums">{formatTimer(recordSeconds)}</span>}
            </button>

            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={`Message vers ${currentChannelMeta.label}...`}
              className="flex-1 min-h-10 px-3.5 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low text-body-md text-light-on-surface"
            />

            <button
              type="submit"
              className="min-h-10 px-4 py-2 rounded-md bg-brand-navy text-on-brand-navy font-headline text-label-md hover:opacity-95 flex items-center gap-1.5 shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
              <span>Envoyer</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
