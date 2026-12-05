'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  CloudLightning, 
  MapPin, 
  ShieldAlert, 
  BarChart3, 
  Download, 
  Bell, 
  Moon, 
  Share2, 
  Compass,
  ChevronRight,
  X,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export default function MonitorTemporaisApp() {
  const [isClient, setIsClient] = useState<boolean>(false);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<'home' | 'info' | 'emerg'>('home');
  const [activeSection, setActiveSection] = useState<'inmet' | 'prox' | 'crit' | null>(null);
  const [showAlertsModal, setShowAlertsModal] = useState<boolean>(false);

  // Weather & GPS State
  const [curLat, setCurLat] = useState<number | null>(null);
  const [curLon, setCurLon] = useState<number | null>(null);
  const [localName, setLocalName] = useState<string>('Aguardando permissão...');
  const [coordsText, setCoordsText] = useState<string>('');
  const [gpsStatus, setGpsStatus] = useState<string>('Aguardando GPS...');
  const [gpsColor] = useState<string>('text-yellow-400');
  const [gpsMsg, setGpsMsg] = useState<string>('Permita a localização para verificar o clima atual');
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Weather Data
  const [currentWeather, setCurrentWeather] = useState<any>(null);
  const [hourlyForecast, setHourlyForecast] = useState<any>(null);
  const [inmetWarnings, setInmetWarnings] = useState<any[]>([]);
  const [inmetLoading, setInmetLoading] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [alertSeverityLevel, setAlertSeverityLevel] = useState<'normal' | 'amarelo' | 'laranja' | 'vermelho'>('normal');

  // Settings & Background
  const [segundoPlano, setSegundoPlano] = useState<boolean>(false);
  const [modalGpsOpen, setModalGpsOpen] = useState<boolean>(false);
  const [dicaBloqueio, setDicaBloqueio] = useState<boolean>(false);
  const [buscandoGps, setBuscandoGps] = useState<boolean>(false);

  // Alarm & Alert State
  const [alertActive, setAlertActive] = useState<boolean>(false);
  const [alertTitle, setAlertTitle] = useState<string>('');
  const [alertMessage, setAlertMessage] = useState<string>('');
  const [shareMsg, setShareMsg] = useState<string>('');

  // PWA Install Prompt State
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [showIOSModal, setShowIOSModal] = useState<boolean>(false);
  const [installing, setInstalling] = useState<boolean>(false);

  // Audio & Vibration refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const lfoRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const vibIntervalRef = useRef<any>(null);

  const iniciarSirene = () => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ac = audioCtxRef.current;
      if (ac.state === 'suspended') ac.resume();
      if (oscRef.current) return;

      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const lfo = ac.createOscillator();
      const lfoGain = ac.createGain();

      osc.type = 'sawtooth';
      osc.frequency.value = 720;
      lfo.frequency.value = 3;
      lfoGain.gain.value = 260;

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.value = 0.2;
      osc.connect(gain);
      gain.connect(ac.destination);

      osc.start();
      lfo.start();

      oscRef.current = osc;
      lfoRef.current = lfo;
      gainRef.current = gain;
    } catch (e) {}
  };

  const pararSirene = () => {
    try {
      if (oscRef.current) {
        oscRef.current.stop();
        oscRef.current.disconnect();
        oscRef.current = null;
      }
      if (lfoRef.current) {
        lfoRef.current.stop();
        lfoRef.current.disconnect();
        lfoRef.current = null;
      }
      if (gainRef.current) {
        gainRef.current.disconnect();
        gainRef.current = null;
      }
    } catch (e) {}
  };

  const dispararVibracao = () => {
    if (!navigator.vibrate) return;
    const pat = () => navigator.vibrate([600, 300, 600, 300]);
    pat();
    if (vibIntervalRef.current) clearInterval(vibIntervalRef.current);
    vibIntervalRef.current = setInterval(pat, 2000);
  };

  const pararVibracao = () => {
    if (vibIntervalRef.current) {
      clearInterval(vibIntervalRef.current);
      vibIntervalRef.current = null;
    }
    if (navigator.vibrate) navigator.vibrate(0);
  };

  const dispararAlerta = useCallback((titulo: string, mensagem: string) => {
    setAlertTitle(titulo);
    setAlertMessage(mensagem);
    setAlertActive(true);
    setAlertSeverityLevel('vermelho');
    iniciarSirene();
    dispararVibracao();
  }, []);

  const fecharAlerta = () => {
    setAlertActive(false);
    pararSirene();
    pararVibracao();
  };

  const avaliarRiscoTemporal = useCallback((data: any) => {
    const h = data?.hourly;
    if (!h || !h.time) return;

    const agora = new Date();
    const limite = new Date(agora.getTime() + 3 * 3600 * 1000);
    const idxs: number[] = [];

    for (let i = 0; i < h.time.length; i++) {
      const t = new Date(h.time[i]);
      if (t >= agora && t <= limite) idxs.push(i);
    }
    if (!idxs.length) return;

    const maxVal = (arr: number[]) => idxs.reduce((m, i) => Math.max(m, Number(arr?.[i]) || 0), 0);
    const rajadas = maxVal(h.wind_gusts_10m);
    const chuva = maxVal(h.precipitation);
    const cape = maxVal(h.cape);
    const codigos = idxs.map((i: number) => h.weather_code?.[i]);

    const motivos: string[] = [];
    if (rajadas >= 90) motivos.push(`Ventos fortes previstos (${Math.round(rajadas)} km/h)`);
    if (codigos.some((c: number) => c === 96 || c === 99)) motivos.push('Possibilidade de tempestade com granizo');
    if (cape >= 2500 && rajadas >= 60) motivos.push('Alta instabilidade atmosférica (CAPE severo)');
    if (chuva >= 40) motivos.push(`Chuva intensa (${chuva.toFixed(0)} mm/h)`);

    if (motivos.length > 0) {
      setAlertSeverityLevel('vermelho');
      dispararAlerta('ALERTA DE TEMPORAL SEVERO', motivos.join(' • '));
    }
  }, [dispararAlerta]);

  const carregarCidadeReverse = useCallback(async (lat: number, lon: number) => {
    try {
      const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=pt`);
      const r = await res.json();
      const cid = r.city || r.locality || r.principalSubdivision || '';
      const uf = String(r.principalSubdivisionCode || '').split('-')[1] || r.principalSubdivision || '';
      const nomeCompleto = [cid, uf].filter(Boolean).join(' - ');
      if (nomeCompleto) {
        setLocalName(nomeCompleto);
      }
    } catch (e) {
      setLocalName(`Lat: ${lat}, Lon: ${lon}`);
    }
  }, []);

  const carregarInmetOficial = useCallback(async () => {
    setInmetLoading(true);
    try {
      const res = await fetch('https://apiprevmet3.inmet.gov.br/avisos/ativos');
      const r = await res.json();
      let lista = [];
      if (Array.isArray(r)) lista = r;
      else if (r && typeof r === 'object') {
        lista = Object.values(r).flat().filter(x => x && typeof x === 'object');
      }
      setInmetWarnings(lista.slice(0, 15));

      if (lista.length > 0) {
        const hasRed = lista.some((w: any) => String(w.severidade || w.cor || '').toLowerCase().includes('vermelho') || String(w.severidade || w.cor || '').toLowerCase().includes('perigo'));
        const hasOrange = lista.some((w: any) => String(w.severidade || w.cor || '').toLowerCase().includes('laranja') || String(w.severidade || w.cor || '').toLowerCase().includes('importante'));
        if (hasRed) setAlertSeverityLevel('vermelho');
        else if (hasOrange) setAlertSeverityLevel('laranja');
        else setAlertSeverityLevel('amarelo');
      }
    } catch (e) {
      setInmetWarnings([]);
    } finally {
      setInmetLoading(false);
    }
  }, []);

  const carregarClimaOpenMeteo = useCallback(async (lat: number, lon: number) => {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,is_day&hourly=temperature_2m,precipitation,precipitation_probability,weather_code,wind_gusts_10m,cape&timezone=auto&forecast_days=2&wind_speed_unit=kmh`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      setCurrentWeather(data.current);
      setHourlyForecast(data.hourly);
      setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
      avaliarRiscoTemporal(data);
    } catch (e) {
      console.error('Erro ao buscar clima:', e);
    }
  }, [avaliarRiscoTemporal]);

  const atualizarTudo = useCallback(async (lat: number, lon: number) => {
    await Promise.allSettled([
      carregarCidadeReverse(lat, lon),
      carregarClimaOpenMeteo(lat, lon),
      carregarInmetOficial()
    ]);
  }, [carregarCidadeReverse, carregarClimaOpenMeteo, carregarInmetOficial]);

  const solicitarGpsReal = useCallback((silent = false) => {
    if (!navigator.geolocation) {
      setGpsStatus('❌ GPS indisponível');
      setGpsMsg('Geolocalização não é suportada por este navegador.');
      setDicaBloqueio(true);
      if (!silent) setModalGpsOpen(true);
      return;
    }

    setBuscandoGps(true);
    setGpsStatus('📡 Obtendo localização real...');
    setGpsMsg('Solicitando permissão e sinal de GPS...');

    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        const acc = Math.round(pos.coords.accuracy || 0);

        setCurLat(lat);
        setCurLon(lon);
        setCoordsText(`Lat: ${lat} | Lon: ${lon} (±${acc} m)`);
        setGpsStatus('✅ GPS Conectado');
        setGpsMsg(`Localização obtida com precisão de ~${acc} m`);
        setBuscandoGps(false);
        setModalGpsOpen(false);

        try {
          localStorage.setItem('alerta_ultimo_local', JSON.stringify({ lat, lon, ativo: segundoPlano }));
        } catch (e) {}

        atualizarTudo(lat, lon);
      },
      err => {
        setBuscandoGps(false);
        setDicaBloqueio(true);
        if (!silent) setModalGpsOpen(true);

        let msg = '❌ Erro ao obter GPS.';
        if (err.code === 1) msg = '❌ Permissão negada. Ative a localização nas configurações do navegador/dispositivo.';
        else if (err.code === 2) msg = '❌ Sinal indisponível. Vá para uma área aberta ou ative o GPS.';
        else if (err.code === 3) msg = '❌ Tempo esgotado ao buscar GPS.';

        setGpsStatus('⚠️ Sem sinal de GPS');
        setGpsMsg(msg);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, [atualizarTudo, segundoPlano]);

  // Client-side mount effect to load localStorage and PWA status safely
  useEffect(() => {
    queueMicrotask(() => {
      setIsClient(true);
      setIsOnline(navigator.onLine);

      const standalone = window.matchMedia('(display-mode: standalone)').matches || 
        (window.navigator as any).standalone === true;
      setIsInstalled(standalone);

      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      setIsIOS(ios);

      try {
        const bg = localStorage.getItem('alerta_bg_ativo') === '1';
        setSegundoPlano(bg);

        const savedLoc = JSON.parse(localStorage.getItem('alerta_ultimo_local') || 'null');
        if (savedLoc && savedLoc.lat) {
          setCurLat(savedLoc.lat);
          setCurLon(savedLoc.lon);
          setLocalName(savedLoc.cid ? `${savedLoc.cid} - ${savedLoc.uf || savedLoc.est}` : `Lat ${savedLoc.lat}, Lon ${savedLoc.lon}`);
          setCoordsText(`Lat: ${savedLoc.lat} | Lon: ${savedLoc.lon} (última conhecida)`);
          setGpsStatus('📡 Usando localização em cache...');
        }
      } catch (e) {}
    });

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstalling(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' }).then(st => {
        if (st.state === 'granted') {
          solicitarGpsReal(true);
        }
      }).catch(() => {});
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [solicitarGpsReal]);

  useEffect(() => {
    if (isClient && curLat !== null && curLon !== null) {
      const timer = setTimeout(() => {
        atualizarTudo(curLat, curLon);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isClient, curLat, curLon, atualizarTudo]);

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIOSModal(true);
      return;
    }
    if (!deferredPrompt) {
      alert('Para instalar, toque no menu do seu navegador (três pontos ⋯) e selecione "Instalar aplicativo" ou "Adicionar à tela inicial".');
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setInstalling(false);
    }
  };

  const usarLocalizacaoRede = async () => {
    setGpsMsg('🌐 Buscando localização aproximada via rede...');
    try {
      const res = await fetch('https://ipapi.co/json/');
      const data = await res.json();
      if (data && data.latitude && data.longitude) {
        const lat = Number(data.latitude.toFixed(5));
        const lon = Number(data.longitude.toFixed(5));
        setCurLat(lat);
        setCurLon(lon);
        setCoordsText(`Lat: ${lat} | Lon: ${lon} (aproximada por IP)`);
        setGpsStatus('🌐 Localização por Rede');
        setGpsMsg('Localização aproximada obtida com sucesso.');
        setModalGpsOpen(false);
        atualizarTudo(lat, lon);
      } else {
        throw new Error('Falha IP');
      }
    } catch (e) {
      setGpsMsg('❌ Falha ao obter localização pela rede. Ative o GPS.');
      setDicaBloqueio(true);
    }
  };

  const compartilharGps = async () => {
    if (curLat === null || curLon === null) {
      setShareMsg('📍 Localização ainda não obtida. Busque o GPS primeiro.');
      return;
    }
    const url = `https://www.google.com/maps?q=${curLat},${curLon}`;
    const texto = `Preciso de Ajuda - Minha localização Atual: ${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Minha Localização', text: texto, url });
        setShareMsg('✅ Localização compartilhada com sucesso!');
      } else {
        await navigator.clipboard.writeText(texto);
        setShareMsg('✅ Link copiado para a área de transferência!');
      }
    } catch (e) {
      setShareMsg(texto);
    }
  };

  const TEMPO_DESC: Record<number, string> = {
    0: 'Céu limpo', 1: 'Predomínio de sol', 2: 'Parcialmente nublado', 3: 'Nublado',
    45: 'Neblina', 48: 'Neblina com geada',
    51: 'Garoa leve', 53: 'Garoa', 55: 'Garoa forte',
    61: 'Chuva leve', 63: 'Chuva moderada', 65: 'Chuva forte',
    80: 'Pancadas leves', 81: 'Pancadas de chuva', 82: 'Pancadas fortes',
    95: '⛈️ Trovoada', 96: '⛈️ Trovoada com granizo', 99: '⛈️ Trovoada severa com granizo'
  };

  if (!isClient) {
    return (
      <div className="min-h-screen bg-black text-gray-100 flex items-center justify-center font-sans">
        <div className="text-center space-y-3">
          <div className="text-4xl animate-bounce">⛈️</div>
          <div className="text-cyan-400 font-bold text-lg">Carregando Monitor de Temporais...</div>
        </div>
      </div>
    );
  }

  const getAlertButtonPulseStyle = () => {
    switch(alertSeverityLevel) {
      case 'vermelho': return 'bg-red-600 text-white border-red-400 animate-ping shadow-lg shadow-red-500/50';
      case 'laranja': return 'bg-orange-500 text-white border-orange-300 animate-pulse shadow-lg shadow-orange-500/50';
      case 'amarelo': return 'bg-yellow-500 text-black border-yellow-200 animate-pulse shadow-lg shadow-yellow-500/50';
      default: return 'bg-zinc-900 text-cyan-400 border-cyan-500/40 hover:bg-zinc-800';
    }
  };

  return (
    <div className="min-h-screen bg-black text-gray-100 flex flex-col font-sans pb-24 selection:bg-cyan-500 selection:text-black">
      
      {/* FULLSCREEN ALARM MODAL */}
      {alertActive && (
        <div className="fixed inset-0 z-50 bg-red-600 flex flex-col items-center justify-center p-6 text-center animate-pulse">
          <div className="text-8xl mb-4">⚠️</div>
          <h2 className="text-3xl md:text-5xl font-black text-white mb-3 tracking-wide">{alertTitle}</h2>
          <p className="text-lg md:text-2xl text-red-100 max-w-xl mb-8 leading-relaxed">{alertMessage}</p>
          <button 
            onClick={fecharAlerta}
            className="px-10 py-5 rounded-full bg-white text-red-600 text-xl font-extrabold shadow-2xl hover:bg-gray-100 active:scale-95 transition"
          >
            SILENCIAR ALARME
          </button>
        </div>
      )}

      {/* WEATHER ALERTS WINDOW MODAL */}
      {showAlertsModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-orange-500 rounded-3xl p-6 max-w-md w-full shadow-2xl shadow-orange-500/20 text-left relative">
            <button 
              onClick={() => setShowAlertsModal(false)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold flex items-center justify-center hover:bg-zinc-700 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <span className="text-3xl">⚠️</span>
              <div>
                <h3 className="text-lg font-extrabold text-orange-400 tracking-tight">Central de Alertas Meteorológicos</h3>
                <span className="text-xs text-zinc-400">Avisos oficiais ativos do INMET e Defesa Civil</span>
              </div>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {inmetLoading ? (
                <div className="text-center text-xs text-zinc-400 py-6">Consultando alertas regionais...</div>
              ) : inmetWarnings.length === 0 ? (
                <div className="p-4 bg-green-950/40 border border-green-600 rounded-2xl text-green-300 text-sm">
                  ✅ <b>Nenhum alerta crítico ativo</b> para sua região no momento. O clima está estável.
                </div>
              ) : (
                inmetWarnings.map((w, i) => {
                  const corSeveridade = String(w.severidade || w.cor || '').toLowerCase();
                  const isRed = corSeveridade.includes('vermelho') || corSeveridade.includes('perigo');
                  const isOrange = corSeveridade.includes('laranja') || corSeveridade.includes('importante');
                  const borderClass = isRed ? 'border-red-500 bg-red-950/40 text-red-200' : isOrange ? 'border-orange-500 bg-orange-950/40 text-orange-200' : 'border-yellow-500 bg-yellow-950/40 text-yellow-200';
                  
                  return (
                    <div key={i} className={`p-4 rounded-2xl border-2 ${borderClass} space-y-1.5`}>
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">{w.titulo || w.descricao || 'Alerta de Tempestade'}</span>
                        <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-black/40 font-bold tracking-wider">{w.severidade || w.cor || 'Aviso'}</span>
                      </div>
                      <p className="text-xs opacity-90 leading-relaxed">{w.instrucoes || w.aviso || 'Atenção às condições meteorológicas adversas na região.'}</p>
                      {w.inicio && <div className="text-[10px] opacity-70 font-mono">Início: {String(w.inicio).slice(0, 16).replace('T', ' ')}</div>}
                    </div>
                  );
                })
              )}
            </div>

            <button 
              onClick={() => setShowAlertsModal(false)}
              className="mt-6 w-full py-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm shadow-lg shadow-orange-500/20 transition"
            >
              Fechar Central de Alertas
            </button>
          </div>
        </div>
      )}

      {/* GPS PERMISSION MODAL */}
      {modalGpsOpen && (
        <div className="fixed inset-0 z-40 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-cyan-500 rounded-3xl p-6 max-w-md w-full shadow-2xl shadow-cyan-500/20 text-center relative">
            <button 
              onClick={() => setModalGpsOpen(false)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-red-950/80 border border-red-500 text-red-400 font-bold flex items-center justify-center hover:bg-red-900 transition"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-5xl mb-3">📍</div>
            <h3 className="text-xl font-bold text-cyan-400 mb-2">Permitir Localização</h3>
            <p className="text-sm text-gray-300 mb-6 leading-relaxed">
              Para monitorar tempestades, emitir alertas em tempo real e consultar o clima exato onde você está, permita o acesso à localização.
            </p>

            <button 
              onClick={() => solicitarGpsReal(false)}
              disabled={buscandoGps}
              className="w-full py-4 rounded-full bg-green-950 border-2 border-green-500 text-green-400 font-bold text-base shadow-lg shadow-green-500/20 hover:bg-green-900 transition mb-3 disabled:opacity-50"
            >
              {buscandoGps ? '📡 OBTENDO GPS...' : '✅ PERMITIR LOCALIZAÇÃO EXATA'}
            </button>

            <button 
              onClick={usarLocalizacaoRede}
              className="w-full py-3 rounded-full bg-purple-950/60 border border-purple-500 text-purple-300 font-semibold text-sm hover:bg-purple-900/60 transition mb-3"
            >
              🌐 Usar Localização Aproximada (Rede)
            </button>

            <button 
              onClick={() => setModalGpsOpen(false)}
              className="w-full py-2.5 rounded-full bg-zinc-800 text-zinc-400 text-xs font-medium hover:bg-zinc-700 transition"
            >
              Agora Não
            </button>

            {dicaBloqueio && (
              <div className="mt-4 p-3 bg-amber-950/60 border border-amber-600/60 rounded-xl text-left text-xs text-amber-200 leading-relaxed">
                <b>⚠️ GPS Bloqueado ou Indisponível:</b><br/>
                • Toque no ícone de <b>cadeado 🔒</b> na barra de endereços do navegador → <b>Permissões</b> → <b>Localização: Permitir</b>.<br/>
                • Verifique se o GPS do aparelho está ativado.
              </div>
            )}
          </div>
        </div>
      )}

      {/* iOS INSTALL GUIDE MODAL */}
      {showIOSModal && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border-2 border-cyan-500 rounded-2xl p-6 max-w-sm w-full text-center relative">
            <button onClick={() => setShowIOSModal(false)} className="absolute top-3 right-3 text-gray-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
            <div className="text-4xl mb-2">📱</div>
            <h3 className="text-lg font-bold text-cyan-300 mb-2">Instalar no iPhone / iPad</h3>
            <p className="text-sm text-gray-300 leading-relaxed mb-4 text-left">
              1. Toque no botão <b>Compartilhar ⬆️</b> na barra inferior do Safari.<br/><br/>
              2. Role para baixo e selecione <b>Adicionar à Tela de Início ➕</b>.<br/><br/>
              3. Toque em <b>Adicionar</b> no canto superior direito.
            </p>
            <button 
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-black font-bold rounded-xl transition"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* TOP HEADER / BAR WITH INSTALL BUTTON */}
      <header className="sticky top-0 z-30 bg-black/90 backdrop-blur-md border-b border-zinc-800 px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl">⛈️</span>
          <div>
            <h1 className="text-base md:text-lg font-extrabold text-cyan-400 tracking-tight leading-none">Monitor de Temporais</h1>
            <span className="text-[10px] text-zinc-400 font-mono tracking-wide">PWA OFICIAL V2.4</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* INSTALL APP BUTTON (Hidden when installed in standalone mode) */}
          {!isInstalled && (
            <button
              onClick={handleInstallClick}
              disabled={installing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold shadow-lg shadow-cyan-500/20 transition active:scale-95 shrink-0"
              title="Instalar aplicativo na tela inicial"
            >
              <Download className="w-3.5 h-3.5 animate-bounce" />
              <span>{installing ? 'Instalando...' : 'Instalar App'}</span>
            </button>
          )}

          {/* Offline indicator badge */}
          {!isOnline && (
            <span className="px-2 py-1 rounded bg-amber-950/80 border border-amber-600 text-amber-300 text-[10px] font-bold">
              OFFLINE
            </span>
          )}
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="max-w-xl mx-auto w-full p-4 flex-1">

        {/* ==================== HOME TAB ==================== */}
        {activeTab === 'home' && (
          <div className="space-y-4">
            
            {/* STATUS CARD */}
            <div className="bg-zinc-950 border border-purple-900/60 rounded-2xl p-4 shadow-xl shadow-purple-950/20">
              <div className="flex items-center justify-between mb-2">
                <span className={`text-sm font-bold ${gpsColor}`}>{gpsStatus}</span>
                <button 
                  onClick={() => solicitarGpsReal(false)} 
                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-cyan-400 text-xs flex items-center gap-1 transition"
                  title="Atualizar GPS"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Atualizar</span>
                </button>
              </div>

              <div className="text-base font-bold text-gray-100 mb-1 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="truncate">{localName}</span>
              </div>

              {coordsText && <div className="text-xs font-mono text-zinc-500 mb-2">{coordsText}</div>}
              <div className="text-xs text-cyan-300 min-h-[1.5em]">{gpsMsg}</div>
            </div>

            {/* QUICK ACTIONS GRID */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 shadow-xl text-center">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-2">
                <button 
                  onClick={() => { if (!curLat) { setModalGpsOpen(true); } else { solicitarGpsReal(false); } }}
                  className="aspect-square rounded-2xl border-2 border-cyan-400/80 bg-zinc-900 text-cyan-400 p-2 flex flex-col items-center justify-center gap-1 shadow-lg shadow-cyan-500/10 hover:bg-cyan-950/30 active:scale-95 transition"
                >
                  <Compass className="w-6 h-6" />
                  <span className="text-xs font-bold leading-tight">BUSCAR<br/>LOCAL</span>
                </button>

                <button 
                  onClick={() => {
                    if (curLat === null || curLon === null) { setModalGpsOpen(true); }
                    else { atualizarTudo(curLat, curLon); alert('Monitoramento contínuo sincronizado!'); }
                  }}
                  className="aspect-square rounded-2xl border-2 border-green-500/80 bg-zinc-900 text-green-400 p-2 flex flex-col items-center justify-center gap-1 shadow-lg shadow-green-500/10 hover:bg-green-950/30 active:scale-95 transition"
                >
                  <CloudLightning className="w-6 h-6 animate-pulse" />
                  <span className="text-xs font-bold leading-tight">MONITORAR<br/>ATIVO</span>
                </button>

                <button 
                  onClick={() => {
                    const novo = !segundoPlano;
                    setSegundoPlano(novo);
                    try { localStorage.setItem('alerta_bg_ativo', novo ? '1' : '0'); } catch {}
                  }}
                  className={`aspect-square rounded-2xl border-2 p-2 flex flex-col items-center justify-center gap-1 transition ${
                    segundoPlano 
                      ? 'border-green-400 bg-green-950/40 text-green-300 shadow-lg shadow-green-500/20' 
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  <Moon className="w-6 h-6" />
                  <span className="text-xs font-bold leading-tight">2º PLANO<br/>{segundoPlano ? 'ON' : 'OFF'}</span>
                </button>

                <button 
                  onClick={() => dispararAlerta('TESTE DE ALERTA', 'Sirene, vibração e aviso visual funcionando perfeitamente.')}
                  className="aspect-square rounded-2xl border-2 border-purple-500/80 bg-zinc-900 text-purple-300 p-2 flex flex-col items-center justify-center gap-1 shadow-lg shadow-purple-500/10 hover:bg-purple-950/30 active:scale-95 transition"
                >
                  <Bell className="w-6 h-6" />
                  <span className="text-xs font-bold leading-tight">TESTAR<br/>ALARME</span>
                </button>
              </div>

              <div className="text-xs text-zinc-400 mt-2">
                {segundoPlano ? '🌙 2º Plano ATIVADO (alertas em segundo plano)' : '🌙 2º Plano DESATIVADO'}
              </div>
            </div>

            {/* REAL-TIME WEATHER CONDITIONS CARD */}
            {currentWeather && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 shadow-xl">
                <h3 className="text-center font-bold text-cyan-400 mb-3 flex items-center justify-center gap-2">
                  <span>🌡️ Condições Agora no Seu Local</span>
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-center">
                    <span className="text-xs text-zinc-400 block mb-1">Temperatura</span>
                    <span className="text-xl font-extrabold text-cyan-300">{Number(currentWeather.temperature_2m).toFixed(1)}°C</span>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-center">
                    <span className="text-xs text-zinc-400 block mb-1">Sensação</span>
                    <span className="text-xl font-extrabold text-cyan-300">{Number(currentWeather.apparent_temperature).toFixed(1)}°C</span>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-center">
                    <span className="text-xs text-zinc-400 block mb-1">Umidade</span>
                    <span className="text-xl font-extrabold text-cyan-300">{currentWeather.relative_humidity_2m}%</span>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-center">
                    <span className="text-xs text-zinc-400 block mb-1">Vento / Rajada</span>
                    <span className="text-lg font-extrabold text-cyan-300">{currentWeather.wind_speed_10m} / {currentWeather.wind_gusts_10m} <span className="text-xs font-normal">km/h</span></span>
                  </div>
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-center col-span-2">
                    <span className="text-xs text-zinc-400 block mb-1">Céu & Condição</span>
                    <span className="text-base font-bold text-green-400">{TEMPO_DESC[currentWeather.weather_code] || 'Condição ' + currentWeather.weather_code}</span>
                  </div>
                </div>
                {lastUpdated && <div className="text-[10px] text-center text-zinc-500 mt-2">Atualizado às {lastUpdated}</div>}
              </div>
            )}

            {/* NAVIGATION BOTTOM BUTTONS TO TABS */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button 
                onClick={() => setActiveTab('info')}
                className="py-4 px-3 rounded-2xl border-2 border-cyan-500 bg-zinc-900 text-cyan-300 font-bold flex flex-col items-center justify-center gap-1 shadow-lg shadow-cyan-500/10 hover:bg-cyan-950/40 transition"
              >
                <BarChart3 className="w-6 h-6" />
                <span>DETALHES E INMET</span>
              </button>

              <button 
                onClick={() => setActiveTab('emerg')}
                className="py-4 px-3 rounded-2xl border-2 border-red-500 bg-zinc-900 text-red-400 font-bold flex flex-col items-center justify-center gap-1 shadow-lg shadow-red-500/10 hover:bg-red-950/40 transition"
              >
                <ShieldAlert className="w-6 h-6" />
                <span>EMERGÊNCIA 199</span>
              </button>
            </div>

          </div>
        )}

        {/* ==================== INFO TAB ==================== */}
        {activeTab === 'info' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-cyan-400">📊 Detalhes Meteorológicos</h2>
              <button 
                onClick={() => setActiveTab('home')}
                className="px-4 py-2 rounded-xl border border-cyan-500 bg-zinc-900 text-cyan-300 text-xs font-bold hover:bg-cyan-950 transition"
              >
                ⬅ Voltar
              </button>
            </div>

            {/* MENU ACCORDIONS */}
            <div className="space-y-2">
              <button 
                onClick={() => setActiveSection(activeSection === 'inmet' ? null : 'inmet')}
                className="w-full py-4 px-6 rounded-2xl border-2 border-purple-500 bg-zinc-900 text-purple-200 font-bold text-left flex items-center justify-between shadow-lg shadow-purple-500/10 hover:bg-purple-950/40 transition"
              >
                <span>🏛️ Avisos oficiais INMET</span>
                <ChevronRight className={`w-5 h-5 transition-transform ${activeSection === 'inmet' ? 'rotate-90' : ''}`} />
              </button>

              {activeSection === 'inmet' && (
                <div className="bg-zinc-950 border border-purple-900/60 rounded-2xl p-4 space-y-3">
                  {inmetLoading ? (
                    <div className="text-center text-xs text-zinc-400 py-4">Consultando avisos oficiais do INMET...</div>
                  ) : inmetWarnings.length === 0 ? (
                    <div className="p-3 bg-green-950/40 border border-green-600 rounded-xl text-green-300 text-xs">
                      ✅ Nenhum aviso meteorológico ativo no momento para sua região.
                    </div>
                  ) : (
                    inmetWarnings.map((a, idx) => (
                      <div key={idx} className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl text-xs space-y-1">
                        <div className="font-bold text-amber-400">{a.descricao || a.titulo || 'Aviso INMET'}</div>
                        <span className="inline-block px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 text-[10px]">{a.severidade || a.cor || 'Aviso'}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              <button 
                onClick={() => setActiveSection(activeSection === 'prox' ? null : 'prox')}
                className="w-full py-4 px-6 rounded-2xl border-2 border-purple-500 bg-zinc-900 text-purple-200 font-bold text-left flex items-center justify-between shadow-lg shadow-purple-500/10 hover:bg-purple-950/40 transition"
              >
                <span>🕒 Previsão próximas 12 horas</span>
                <ChevronRight className={`w-5 h-5 transition-transform ${activeSection === 'prox' ? 'rotate-90' : ''}`} />
              </button>

              {activeSection === 'prox' && (
                <div className="bg-zinc-950 border border-purple-900/60 rounded-2xl p-4 space-y-2 max-h-96 overflow-y-auto">
                  {!hourlyForecast || !hourlyForecast.time ? (
                    <div className="text-center text-xs text-zinc-400 py-4">Aguardando dados de previsão...</div>
                  ) : (
                    hourlyForecast.time.slice(0, 12).map((tStr: string, i: number) => {
                      const t = new Date(tStr);
                      return (
                        <div key={i} className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl text-xs flex items-center justify-between">
                          <div>
                            <span className="font-bold text-cyan-300">{t.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                            <span className="text-zinc-400 ml-2">{TEMPO_DESC[hourlyForecast.weather_code[i]] || 'Condição'}</span>
                          </div>
                          <div className="text-right text-zinc-300">
                            🌡️ {hourlyForecast.temperature_2m[i]}°C | 🌧️ {hourlyForecast.precipitation[i]} mm
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              <button 
                onClick={() => setActiveSection(activeSection === 'crit' ? null : 'crit')}
                className="w-full py-4 px-6 rounded-2xl border-2 border-purple-500 bg-zinc-900 text-purple-200 font-bold text-left flex items-center justify-between shadow-lg shadow-purple-500/10 hover:bg-purple-950/40 transition"
              >
                <span>⚙️ Critérios de disparo</span>
                <ChevronRight className={`w-5 h-5 transition-transform ${activeSection === 'crit' ? 'rotate-90' : ''}`} />
              </button>

              {activeSection === 'crit' && (
                <div className="bg-zinc-950 border border-purple-900/60 rounded-2xl p-4 text-xs text-zinc-300 space-y-2 leading-relaxed">
                  <p>• O alarme sonoro e visual dispara automaticamente se houver aviso oficial do <b>INMET</b> (Perigo/Vermelho/Laranja) para tempestades ou vendavais.</p>
                  <p>• Previsão nas próximas 3 horas com rajadas de vento &ge; 90 km/h, granizo ou chuva intensa (&ge; 40 mm/h).</p>
                  <p>• Com o <b>2º PLANO ATIVADO</b>, o aplicativo verifica periodicamente o risco em segundo plano.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== EMERGÊNCIA TAB ==================== */}
        {activeTab === 'emerg' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-red-500">🚨 Telefones de Emergência</h2>
              <button 
                onClick={() => setActiveTab('home')}
                className="px-4 py-2 rounded-xl border border-red-500 bg-zinc-900 text-red-300 text-xs font-bold hover:bg-red-950 transition"
              >
                ⬅ Voltar
              </button>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 text-xs text-zinc-300">
              Toque no número para ligar imediatamente. Durante temporais, afaste-se de janelas, árvores e postes.
            </div>

            <div className="space-y-2.5">
              {[
                { nome: 'Defesa Civil', desc: 'Temporais, enchentes, vendavais', num: '199', cor: 'border-red-500 bg-red-950/40 text-red-300' },
                { nome: 'Bombeiros', desc: 'Resgate, incêndio, quedas de árvore', num: '193', cor: 'border-orange-500 bg-orange-950/40 text-orange-300' },
                { nome: 'SAMU', desc: 'Urgência médica', num: '192', cor: 'border-red-500 bg-red-950/40 text-red-300' },
                { nome: 'Polícia Militar', desc: 'Emergências policiais', num: '190', cor: 'border-blue-500 bg-blue-950/40 text-blue-300' },
                { nome: 'Polícia Rodoviária Federal', desc: 'Rodovias federais', num: '191', cor: 'border-cyan-500 bg-cyan-950/40 text-cyan-300' },
                { nome: 'Emergência Móvel Global', desc: 'Funciona mesmo sem sinal', num: '112', cor: 'border-green-500 bg-green-950/40 text-green-300' },
              ].map((t, idx) => (
                <a 
                  key={idx}
                  href={`tel:${t.num}`}
                  className={`p-4 rounded-2xl border-2 ${t.cor} flex items-center justify-between shadow-lg transition hover:scale-[1.01]`}
                >
                  <div>
                    <div className="font-extrabold text-base">{t.nome}</div>
                    <div className="text-xs opacity-80">{t.desc}</div>
                  </div>
                  <div className="text-2xl font-black font-mono tracking-wider">{t.num}</div>
                </a>
              ))}

              {/* COPEL PARANÁ (AT THE END, MATCHING OTHER BUTTONS IN SIZE AND FONT) */}
              <a 
                href="https://wa.me/554130138973" 
                target="_blank" 
                rel="noopener noreferrer"
                className="p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-950/40 text-emerald-300 flex items-center justify-between shadow-lg transition hover:scale-[1.01]"
              >
                <div>
                  <div className="font-extrabold text-base">Copel PR (WhatsApp)</div>
                  <div className="text-xs opacity-80">Falta de luz e temporais</div>
                </div>
                <div className="text-sm font-black font-mono tracking-wider bg-emerald-900/60 px-3 py-1.5 rounded-xl border border-emerald-500/50">
                  (41) 3013-8973 ↗
                </div>
              </a>

              <a 
                href="tel:08005100116"
                className="p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-950/40 text-emerald-300 flex items-center justify-between shadow-lg transition hover:scale-[1.01]"
              >
                <div>
                  <div className="font-extrabold text-base">Copel PR (Telefone)</div>
                  <div className="text-xs opacity-80">Atendimento 0800 gratuito</div>
                </div>
                <div className="text-base font-black font-mono tracking-wider">
                  0800 51 00 116
                </div>
              </a>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 text-center space-y-3">
              <button 
                onClick={compartilharGps}
                className="w-full py-4 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-lg shadow-red-500/20 transition flex items-center justify-center gap-2"
              >
                <Share2 className="w-5 h-5" />
                <span>COMPARTILHAR MINHA LOCALIZAÇÃO GPS</span>
              </button>
              {shareMsg && <div className="text-xs text-cyan-300">{shareMsg}</div>}
            </div>

          </div>
        )}

      </main>

      {/* FLOATING NAVIGATION / TAB BAR WITH FLASHING ALERT BUTTON */}
      <nav className="fixed bottom-0 left-0 right-0 bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800 p-3 flex justify-around items-center z-20 max-w-xl mx-auto">
        <button 
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center gap-1 text-xs font-bold transition ${activeTab === 'home' ? 'text-cyan-400' : 'text-zinc-500 hover:text-zinc-300'}`}
        >
          <CloudLightning className="w-5 h-5" />
          <span>Monitor</span>
        </button>

        <button 
          onClick={() => setActiveTab('info')}
          className={`flex flex-col items-center gap-1 text-xs font-bold transition ${activeTab === 'info' ? 'text-cyan-400' : 'text-zinc-500 hover:text-zinc-300'}`}
        >
          <BarChart3 className="w-5 h-5" />
          <span>Detalhes</span>
        </button>

        {/* FLASHING ALERT BUTTON IN FIXED MENU */}
        <button 
          onClick={() => setShowAlertsModal(true)}
          className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl border-2 text-xs font-black transition ${getAlertButtonPulseStyle()}`}
          title="Ver Central de Alertas"
        >
          <AlertTriangle className="w-5 h-5" />
          <span className="text-[10px] tracking-wider uppercase">Alertas</span>
        </button>

        <button 
          onClick={() => setActiveTab('emerg')}
          className={`flex flex-col items-center gap-1 text-xs font-bold transition ${activeTab === 'emerg' ? 'text-red-400' : 'text-zinc-500 hover:text-zinc-300'}`}
        >
          <ShieldAlert className="w-5 h-5" />
          <span>Emergência</span>
        </button>
      </nav>

    </div>
  );
}
