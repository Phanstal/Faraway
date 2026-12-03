import { useEffect, useId, useRef, useState } from 'react';
import { initialSurface, type Surface } from './surface';
import { postToHost, type SessionState, type View } from './host';

type TaskName = string;
type RestStep = 'prompt' | 'countdown' | 'ready';

// The Make prototype compresses the focus block to 60s so reviewers can watch a
// full cycle; the shipped app keeps the real 20-20-20 rule (20 min focus, 20 s
// eye break). This constant is the only intentional behavioural difference and
// changes nothing about the layout.
const SESSION_SECONDS = 20 * 60;
const REST_SECONDS = 20;
const SESSION_MINUTES = SESSION_SECONDS / 60;

const initialStats: Record<TaskName, { completed: number; interrupted: number }> = {
  Code: { completed: 3, interrupted: 1 },
  Read: { completed: 1, interrupted: 0 },
  Email: { completed: 1, interrupted: 1 },
};

/* ------------------------------------------------------------------- icons -- */

function Icon({
  name,
  size = 18,
  strokeWidth = 1.8,
}: {
  name: 'eye' | 'gear' | 'chart' | 'timer' | 'moon' | 'chevron' | 'collapse' | 'expand';
  size?: number;
  strokeWidth?: number;
}) {
  const paths = {
    eye: (
      <>
        <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.75" />
      </>
    ),
    gear: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 8.94 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.54-1.02H3v-4h.08A1.7 1.7 0 0 0 4.6 8.94a1.7 1.7 0 0 0-.34-1.88L4.2 7l2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10.02 3H10V3h4v.08A1.7 1.7 0 0 0 15.06 4.6a1.7 1.7 0 0 0 1.88-.34L17 4.2 19.83 7l-.06.06A1.7 1.7 0 0 0 19.4 9c.23.62.83 1.03 1.5 1.03H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z" />
      </>
    ),
    chart: (
      <>
        <path d="M5 20V10M12 20V4M19 20v-7" />
        <path d="M3 20h18" />
      </>
    ),
    timer: (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 1.5M9 2h6M12 5V2" />
      </>
    ),
    moon: <path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z" />,
    chevron: <path d="m8 10 4 4 4-4" />,
    collapse: (
      <>
        <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
        <path d="M8 15h8" />
      </>
    ),
    expand: (
      <>
        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M21 16v5h-5" />
        <path d="m3 8 5-5m13 5-5-5M3 16l5 5m13-5-5 5" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

/* ------------------------------------------------------------------- parts -- */

function ProgressRing({
  seconds,
  total,
  size = 210,
  compact = false,
  label,
}: {
  seconds: number;
  total: number;
  size?: number;
  compact?: boolean;
  label?: string;
}) {
  const gradientId = useId();
  const stroke = compact ? 7 : 9;
  const radius = size / 2 - stroke - 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, seconds / total));

  return (
    <div
      className={`progress-ring ${compact ? 'progress-ring--compact' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient
            id={gradientId}
            x1="0"
            y1="0"
            x2={size}
            y2={size}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#9DBFDA" />
            <stop offset="18%" stopColor="#96CDBF" />
            <stop offset="58%" stopColor="#A8D8C8" />
            <stop offset="84%" stopColor="#8FC8B8" />
            <stop offset="100%" stopColor="#E8D6A2" />
          </linearGradient>
        </defs>
        <circle
          className="ring-track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
        />
        <circle
          className="ring-progress"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          style={{ stroke: `url(#${gradientId})` }}
        />
      </svg>
      <div className="ring-content">
        {label && <span>{label}</span>}
        <strong>{formatTime(seconds)}</strong>
      </div>
    </div>
  );
}

function TaskChips({
  tasks,
  selected,
  onSelect,
}: {
  tasks: TaskName[];
  selected: TaskName | null;
  onSelect: (task: TaskName) => void;
}) {
  return (
    <div className="task-chips" aria-label="Choose a task">
      {tasks.map((task) => (
        <button
          key={task}
          className={`task-chip ${selected === task ? 'selected' : ''}`}
          onClick={() => onSelect(task)}
          aria-pressed={selected === task}
        >
          {task}
        </button>
      ))}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      className={`toggle ${checked ? 'on' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
    >
      <span />
    </button>
  );
}

/* --------------------------------------------------------------------- app -- */

export default function App() {
  const [surface, setSurface] = useState<Surface>(initialSurface);
  const [view, setView] = useState<View>('timer');
  const [selectedTask, setSelectedTask] = useState<TaskName | null>(null);
  const [tasks, setTasks] = useState<TaskName[]>(['Code', 'Read', 'Email']);
  const [sessionState, setSessionState] = useState<SessionState>('idle');
  const [focusSeconds, setFocusSeconds] = useState(SESSION_SECONDS);
  const [restSeconds, setRestSeconds] = useState(REST_SECONDS);
  const [restStep, setRestStep] = useState<RestStep>('prompt');
  const [showRestartPrompt, setShowRestartPrompt] = useState(false);
  const [mainWindowOpen, setMainWindowOpen] = useState(true);
  const [stats, setStats] = useState(initialStats);
  const [statsRange, setStatsRange] = useState<'daily' | 'weekly'>('daily');
  const [launchAtLogin, setLaunchAtLogin] = useState(
    () => window.__farawayConfig?.launchAtLogin ?? true,
  );
  const [mute, setMute] = useState(true);
  const [pressProgress, setPressProgress] = useState(0);
  const holdStart = useRef<number | null>(null);
  const holdFrame = useRef<number | null>(null);

  const todayCompleted = Object.values(stats).reduce((sum, item) => sum + item.completed, 0);
  const todayInterrupted = Object.values(stats).reduce((sum, item) => sum + item.interrupted, 0);
  const weeklyDays = [
    { day: 'Mon', sessions: [2, 1, 1] },
    { day: 'Tue', sessions: [3, 1, 0] },
    { day: 'Wed', sessions: [2, 2, 1] },
    { day: 'Thu', sessions: [3, 0, 1] },
    { day: 'Fri', sessions: [2, 1, 2] },
    { day: 'Sat', sessions: [1, 1, 1] },
    { day: 'Sun', sessions: [1, 1, 1] },
  ];
  const weeklyCompleted = weeklyDays.reduce(
    (weekTotal, item) => weekTotal + item.sessions.reduce((dayTotal, count) => dayTotal + count, 0),
    0,
  );
  const maxDailySessions = Math.max(
    ...weeklyDays.map((item) => item.sessions.reduce((sum, count) => sum + count, 0)),
  );

  useEffect(() => {
    if (sessionState !== 'running') return;
    const timer = window.setInterval(() => {
      setFocusSeconds((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          setSessionState('resting');
          setRestSeconds(REST_SECONDS);
          setRestStep('prompt');
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionState, selectedTask]);

  useEffect(() => {
    if (sessionState !== 'resting' || restStep !== 'countdown') return;
    const timer = window.setInterval(() => {
      setRestSeconds((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          setRestStep('ready');
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sessionState, restStep]);

  const statusLabel =
    sessionState === 'running'
      ? `Focusing ${formatTime(focusSeconds)}`
      : sessionState === 'paused'
        ? `Paused ${formatTime(focusSeconds)}`
        : sessionState === 'resting'
          ? 'Resting'
          : 'Idle';

  function toggleTimer() {
    if (!selectedTask) return;
    setShowRestartPrompt(false);
    setSessionState((current) => (current === 'running' ? 'paused' : 'running'));
  }

  function returnToMainForRestart() {
    if (selectedTask && focusSeconds === 0) {
      setStats((previous) => ({
        ...previous,
        [selectedTask]: {
          ...previous[selectedTask],
          completed: previous[selectedTask].completed + 1,
        },
      }));
    }
    setPressProgress(0);
    setFocusSeconds(SESSION_SECONDS);
    setSessionState('idle');
    setRestStep('prompt');
    setView('timer');
    setShowRestartPrompt(true);
  }

  function endRestEarly() {
    if (selectedTask && focusSeconds === 0) {
      setStats((previous) => ({
        ...previous,
        [selectedTask]: {
          ...previous[selectedTask],
          interrupted: previous[selectedTask].interrupted + 1,
        },
      }));
    }
    setPressProgress(0);
    setFocusSeconds(SESSION_SECONDS);
    setSessionState('idle');
    setRestStep('prompt');
    setShowRestartPrompt(false);
  }

  function beginHold() {
    if (holdStart.current !== null) return;
    holdStart.current = performance.now();
    const update = (now: number) => {
      if (holdStart.current === null) return;
      const progress = Math.min(1, (now - holdStart.current) / 1500);
      setPressProgress(progress);
      if (progress >= 1) {
        holdStart.current = null;
        endRestEarly();
        return;
      }
      holdFrame.current = requestAnimationFrame(update);
    };
    holdFrame.current = requestAnimationFrame(update);
  }

  function cancelHold() {
    holdStart.current = null;
    if (holdFrame.current) cancelAnimationFrame(holdFrame.current);
    setPressProgress(0);
  }

  function showRestPreview() {
    setRestSeconds(REST_SECONDS);
    setRestStep('prompt');
    setSessionState('resting');
  }

  /* ------------------------------------------------------------- host sync -- */

  useEffect(() => {
    document.body.dataset.surface = surface;
  }, [surface]);

  useEffect(() => {
    postToHost({ type: 'state', session: sessionState, view });
  }, [sessionState, view]);

  /* Report the natural size of the visible surface so the host panel hugs it. */
  useEffect(() => {
    let frame = 0;
    const report = () => {
      // The window surface reports nothing while the window is hidden, so the
      // host keeps the last real height instead of shrinking to a stub.
      if (surface === 'window' && !mainWindowOpen) return;
      const desktop = document.querySelector<HTMLElement>('.desktop');
      if (!desktop) return;
      const rect = desktop.getBoundingClientRect();
      postToHost({
        type: 'height',
        height: Math.ceil(rect.height),
        width: Math.ceil(rect.width),
      });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => requestAnimationFrame(report));
    };
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    window.addEventListener('resize', schedule);
    void document.fonts?.ready.then(schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [
    surface,
    view,
    sessionState,
    showRestartPrompt,
    statsRange,
    tasks,
    selectedTask,
    mainWindowOpen,
  ]);

  useEffect(() => {
    window.__faraway = {
      setSurface: (next) => setSurface(next),
      action: (name) => {
        switch (name) {
          case 'startPause':
            if (selectedTask && sessionState !== 'resting') toggleTimer();
            break;
          case 'restPreview':
            showRestPreview();
            break;
          case 'settings':
            setView('settings');
            break;
          case 'statistics':
            setView('statistics');
            break;
          case 'timer':
            setView('timer');
            break;
          case 'toggleLaunchAtLogin':
            setLaunchAtLogin((value) => !value);
            break;
          case 'windowShown':
            setMainWindowOpen(true);
            break;
          case 'windowHidden':
            setMainWindowOpen(false);
            break;
        }
      },
    };
  });

  useEffect(() => {
    postToHost({ type: 'launchAtLogin', enabled: launchAtLogin });
  }, [launchAtLogin]);

  /* --------------------------------------------------------------- restore -- */

  const restPanel = (
    <section className="rest-card scenic-rest-card" role="dialog" aria-modal="true">
      <div className="sound-cue">
        <span />
        {restStep === 'prompt'
          ? 'Focus complete'
          : restStep === 'countdown'
            ? 'Eye break in progress'
            : 'Break complete'}
      </div>

      <p className="distance-label">
        {restStep === 'prompt'
          ? '20–20–20 EYE BREAK'
          : restStep === 'countdown'
            ? 'DISTANCE BREAK'
            : 'BREAK COMPLETE'}
      </p>
      <h2>
        {restStep === 'prompt'
          ? 'Time to rest your eyes.'
          : restStep === 'countdown'
            ? 'Look 20 meters away.'
            : 'Ready to focus again?'}
      </h2>
      <p className="rest-guidance">
        {restStep === 'prompt'
          ? 'Find a real view at least 20 meters away before you begin.'
          : restStep === 'countdown'
            ? 'Keep your gaze on the distant view and blink gently for 20 seconds.'
            : 'Your 20-second eye break is complete.'}
      </p>

      <div className={`scenic-eye-wrap ${restStep === 'countdown' ? 'is-blinking' : ''}`}>
        <svg
          className="scenic-eye"
          viewBox="0 0 600 320"
          role="img"
          aria-label="An eye with a distant landscape reflected in its pupil"
        >
          <defs>
            <linearGradient id="eye-surface" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#edf5fb" />
              <stop offset="46%" stopColor="#f0eef8" />
              <stop offset="72%" stopColor="#fff2dd" />
              <stop offset="100%" stopColor="#e2f2ec" />
            </linearGradient>
          </defs>
          <path
            className="eye-surface"
            d="M24 160C91 58 183 22 300 22s209 36 276 138c-67 102-159 138-276 138S91 262 24 160Z"
            fill="url(#eye-surface)"
          />
          <path
            className="eye-outline"
            d="M24 160C91 58 183 22 300 22s209 36 276 138c-67 102-159 138-276 138S91 262 24 160Z"
          />
        </svg>
        <div className="icon-landscape-pupil" aria-hidden="true">
          <span />
        </div>
        {restStep === 'countdown' && <strong className="scenic-countdown">{restSeconds}</strong>}
        {restStep === 'ready' && <strong className="scenic-countdown">0</strong>}
      </div>

      {restStep === 'prompt' && (
        <button
          className="primary-button rest-continue"
          onClick={() => {
            setRestSeconds(REST_SECONDS);
            setRestStep('countdown');
          }}
        >
          Start 20-second eye break
        </button>
      )}
      {restStep === 'countdown' && (
        <button
          className="long-press"
          onPointerDown={beginHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
        >
          <span className="hold-fill" style={{ transform: `scaleX(${pressProgress})` }} />
          <span className="hold-label">
            <span className="hold-ring">
              <i style={{ opacity: Math.max(0.22, pressProgress) }} />
            </span>
            Long-press 1.5s to end early
          </span>
        </button>
      )}
      {restStep === 'ready' && (
        <button className="primary-button rest-continue" onClick={returnToMainForRestart}>
          Resume Focus
        </button>
      )}
    </section>
  );

  const bottomNav = (
    <nav className="bottom-nav" aria-label="Main navigation">
      <button className={view === 'timer' ? 'active' : ''} onClick={() => setView('timer')}>
        <Icon name="timer" size={18} />
        <span>Timer</span>
      </button>
      <button
        className={view === 'statistics' ? 'active' : ''}
        onClick={() => setView('statistics')}
      >
        <Icon name="chart" size={18} />
        <span>Statistics</span>
      </button>
      <button className={view === 'settings' ? 'active' : ''} onClick={() => setView('settings')}>
        <Icon name="gear" size={18} />
        <span>Settings</span>
      </button>
    </nav>
  );

  if (surface === 'rest') {
    return (
      <main className="desktop">
        <div className="rest-backdrop">{restPanel}</div>
      </main>
    );
  }

  if (surface === 'popover') {
    return (
      <main className="desktop">
        <section className="popover" aria-label="Faraway menu bar popover">
          <div className="popover-notch" />
          <div className="popover-top">
            <div>
              <span className={`status-dot ${sessionState}`} />
              <span>{statusLabel}</span>
            </div>
            <div className="popover-actions">
              {!mainWindowOpen && (
                <button
                  className="icon-button reopen-window-button"
                  aria-label="Show main window"
                  title="Show main window"
                  onClick={() => {
                    setMainWindowOpen(true);
                    postToHost({ type: 'reveal', surface: 'window' });
                  }}
                >
                  <Icon name="expand" size={16} />
                </button>
              )}
              <button
                className="icon-button"
                aria-label="Open settings"
                title="Open settings"
                onClick={() => {
                  setView('settings');
                  setMainWindowOpen(true);
                  postToHost({ type: 'reveal', surface: 'window' });
                }}
              >
                <Icon name="gear" size={17} />
              </button>
            </div>
          </div>
          <TaskChips tasks={tasks} selected={selectedTask} onSelect={setSelectedTask} />
          <div className="popover-ring">
            <ProgressRing seconds={focusSeconds} total={SESSION_SECONDS} size={164} compact />
          </div>
          <button
            className="primary-button"
            disabled={!selectedTask || sessionState === 'resting'}
            onClick={toggleTimer}
          >
            {sessionState === 'running' ? 'Pause' : 'Start'}
          </button>
          <div className="popover-footer">
            <span>
              Today <strong>{todayCompleted} done</strong>
              <i>·</i>
              {todayInterrupted} interrupted
            </span>
            <button className="text-link" onClick={showRestPreview}>
              Rest preview
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="desktop">
      {mainWindowOpen && (
        <section className="app-window">
          <button
            className="window-visibility-button"
            aria-label="Hide main window"
            title="Hide main window"
            onClick={() => {
              // Native chrome: the card *is* the window, so hiding it closes the
              // real panel instead of only removing it from a mock desktop.
              setMainWindowOpen(false);
              postToHost({ type: 'windowVisibility', open: false });
            }}
          >
            <Icon name="collapse" size={16} />
          </button>
          {view === 'timer' && (
            <div className="window-content timer-view">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">{statusLabel}</p>
                  <h1>What are you focusing on?</h1>
                </div>
              </div>
              <TaskChips tasks={tasks} selected={selectedTask} onSelect={setSelectedTask} />
              {showRestartPrompt ? (
                <div className="restart-panel">
                  <div className="rest-eye rest-eye--ready">
                    <Icon name="timer" size={38} strokeWidth={1.45} />
                  </div>
                  <p className="confirm-kicker">BREAK COMPLETE</p>
                  <h2>Ready to focus again?</h2>
                  <p>
                    Choose a task above, then start another {SESSION_MINUTES}-minute focus session
                    {selectedTask ? ` on ${selectedTask}` : ''}.
                  </p>
                  <button className="primary-button" disabled={!selectedTask} onClick={toggleTimer}>
                    Start {SESSION_MINUTES}-minute focus
                  </button>
                  <button className="secondary-button" onClick={() => setShowRestartPrompt(false)}>
                    Not now
                  </button>
                </div>
              ) : (
                <>
                  <div className="main-ring">
                    <ProgressRing
                      seconds={focusSeconds}
                      total={SESSION_SECONDS}
                      label={selectedTask ?? 'Choose a task'}
                    />
                  </div>
                  <button
                    className="primary-button main-action"
                    disabled={!selectedTask || sessionState === 'resting'}
                    onClick={toggleTimer}
                  >
                    {sessionState === 'running' ? 'Pause session' : 'Start session'}
                  </button>
                  <p className="quiet-note">
                    {selectedTask
                      ? `We’ll remind your eyes to rest in ${SESSION_MINUTES} minutes.`
                      : 'Choose a task to begin your session.'}
                  </p>
                </>
              )}

              <div className="today-card">
                <div className="today-header">
                  <span>Today</span>
                  <strong>{todayCompleted} sessions</strong>
                </div>
                <div className="task-summary">
                  {tasks.map((task, index) => (
                    <div key={task}>
                      <span className={`summary-dot dot-${index}`} />
                      <span>{task}</span>
                      <strong>{stats[task].completed}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {view === 'statistics' && (
            <div className="window-content stats-view">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">A gentle overview</p>
                  <h1>Your eye-care rhythm</h1>
                </div>
              </div>
              <div className="segmented-control">
                <button
                  className={statsRange === 'daily' ? 'active' : ''}
                  onClick={() => setStatsRange('daily')}
                >
                  Daily
                </button>
                <button
                  className={statsRange === 'weekly' ? 'active' : ''}
                  onClick={() => setStatsRange('weekly')}
                >
                  Weekly
                </button>
              </div>
              <div className="stats-date">
                {statsRange === 'daily' ? 'Today' : 'This week'}
                <span>
                  {statsRange === 'daily'
                    ? `${todayCompleted} completed`
                    : `${weeklyCompleted} completed`}
                </span>
              </div>
              {statsRange === 'daily' ? (
                <div className="stats-columns">
                  {tasks.map((task, index) => (
                    <div className="stat-column" key={task}>
                      <div className={`stat-icon stat-icon-${index}`}>{task.slice(0, 1)}</div>
                      <h2>{task}</h2>
                      <strong>
                        {stats[task].completed}
                        <small>Completed</small>
                      </strong>
                      <span className="interrupted">{stats[task].interrupted} interrupted</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="weekly-share-card">
                  <div className="weekly-chart" aria-label="Daily focus distribution for this week">
                    {weeklyDays.map((item) => {
                      const dayTotal = item.sessions.reduce((sum, count) => sum + count, 0);
                      return (
                        <div className="weekly-day" key={item.day}>
                          <div className="weekly-column">
                            <div
                              className="weekly-stack"
                              style={{ height: `${(dayTotal / maxDailySessions) * 100}%` }}
                            >
                              <span className="weekly-total">{dayTotal}</span>
                              {item.sessions.map((count, index) =>
                                count > 0 ? (
                                  <span
                                    className={`weekly-segment weekly-segment-${index}`}
                                    style={{ flexGrow: count }}
                                    title={`${tasks[index]}: ${count} session${count === 1 ? '' : 's'}`}
                                    key={tasks[index]}
                                  />
                                ) : null,
                              )}
                            </div>
                          </div>
                          <strong className="weekly-day-label">{item.day}</strong>
                        </div>
                      );
                    })}
                  </div>
                  <div className="weekly-legend">
                    {tasks.map((task, index) => (
                      <div className="weekly-legend-item" key={task}>
                        <span className={`weekly-swatch weekly-swatch-${index}`} />
                        <strong>{task}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="wellness-note">
                <Icon name="eye" size={20} />
                <p>
                  Every pause helps. Interrupted sessions aren’t failures—they’re simply part of
                  your day.
                </p>
              </div>
            </div>
          )}

          {view === 'settings' && (
            <div className="window-content settings-view">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">Preferences</p>
                  <h1>Make Faraway yours</h1>
                </div>
              </div>
              <div className="settings-group">
                <div className="setting-row">
                  <div>
                    <strong>Launch at login</strong>
                    <span>Keep eye care close at hand.</span>
                  </div>
                  <Toggle
                    checked={launchAtLogin}
                    onChange={() => setLaunchAtLogin((value) => !value)}
                    label="Launch at login"
                  />
                </div>
              </div>

              <div className="settings-label">GLOBAL SHORTCUTS</div>
              <div className="settings-group">
                <div className="setting-row shortcut-row">
                  <div>
                    <strong>Start or pause</strong>
                  </div>
                  <button className="shortcut-input">⌥ Space</button>
                </div>
                <div className="setting-row shortcut-row">
                  <div>
                    <strong>Open Faraway</strong>
                  </div>
                  <button className="shortcut-input">⌥ F</button>
                </div>
              </div>

              <div className="settings-group">
                <div className="setting-row">
                  <div>
                    <strong>Mute when asleep or in Do Not Disturb</strong>
                    <span>Follow your Mac’s focus and sleep state.</span>
                  </div>
                  <Toggle
                    checked={mute}
                    onChange={() => setMute((value) => !value)}
                    label="Mute when asleep or in Do Not Disturb"
                  />
                </div>
              </div>

              <div className="settings-label">TASK NAMES</div>
              <div className="task-fields">
                {tasks.map((task, index) => (
                  <label key={`${index}-${task}`}>
                    <span>{index + 1}</span>
                    <input
                      value={task}
                      maxLength={12}
                      onChange={(event) => {
                        const renamedTask = event.target.value;
                        const next = [...tasks];
                        next[index] = renamedTask;
                        setTasks(next);
                        setStats((previous) => {
                          const nextStats = { ...previous };
                          nextStats[renamedTask] = previous[task] ?? {
                            completed: 0,
                            interrupted: 0,
                          };
                          if (renamedTask !== task) delete nextStats[task];
                          return nextStats;
                        });
                        if (selectedTask === task) setSelectedTask(renamedTask);
                      }}
                      aria-label={`Task ${index + 1} name`}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {bottomNav}
        </section>
      )}
    </main>
  );
}
