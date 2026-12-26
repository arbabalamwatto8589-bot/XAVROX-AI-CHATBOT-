import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { AppMode } from '../types/chat';
import { isRtlText } from '../lib/text';
import { XavroxLogo } from './XavroxLogo';
import { TypingRotator } from './TypingRotator';

interface WelcomeScreenProps {
  mode: AppMode;
  compact?: boolean;
  onSelectPrompt: (prompt: string) => void;
  onSelectImagePrompt?: (prompt: string) => void;
}

interface StarterPromptItem {
  title: string;
  prompt: string;
  action?: 'chat' | 'images';
}

const PROMPTS_BY_MODE: Partial<Record<AppMode, StarterPromptItem[]>> = {
  chat: [
    {
      title: "Today's update",
      prompt: 'What is the latest news in Pakistan today?',
    },
    {
      title: 'Create an image',
      prompt: 'Create an image of a small house in the mountains at sunset.',
      action: 'images',
    },
    {
      title: 'Write for me',
      prompt: 'Write a short motivational story for students.',
    },
    {
      title: 'Learn something new',
      prompt: 'Explain how the internet works in very simple words.',
    },
  ],
  app: [
    {
      title: 'Todo App',
      prompt: 'Build a clean todo app with add, complete, delete, and filter buttons.',
    },
    {
      title: 'Expense Tracker',
      prompt: 'Build a clean daily expense tracker app with categories, totals, and delete option.',
    },
    {
      title: 'Calculator App',
      prompt: 'Create a modern scientific calculator app with a clean white design.',
    },
    {
      title: 'Focus Timer',
      prompt: 'Create a Pomodoro focus timer app with start, pause, reset, and session counter.',
    },
  ],
  website: [
    {
      title: 'Portfolio Website',
      prompt: 'Build a modern, clean, responsive portfolio website with projects and contact sections.',
    },
    {
      title: 'SaaS Landing Page',
      prompt: 'Build a clean minimal SaaS landing page with hero, features, pricing, and contact form.',
    },
    {
      title: 'Restaurant Website',
      prompt: 'Create a stylish restaurant website with a menu showcase and table booking form.',
    },
    {
      title: 'Agency Website',
      prompt: 'Create a modern digital agency website with services, selected work, and inquiry section.',
    },
  ],
  game: [
    {
      title: 'Snake Game',
      prompt: 'Snake game',
    },
    {
      title: 'Flappy Bird',
      prompt: 'Flappy bird game',
    },
    {
      title: 'Car Racing',
      prompt: 'Car racing game',
    },
    {
      title: 'Memory Match',
      prompt: 'Memory match game',
    },
    {
      title: 'Fruit Catcher',
      prompt: 'Fruit catcher game',
    },
  ],
  model3d: [
    { title: 'Vehicle', prompt: 'Create a 3D model of a colorful sports car' },
    { title: 'Architecture', prompt: 'Create a 3D model of a modern house' },
    { title: 'Space', prompt: 'Create a 3D scene of a rocket and planets' },
  ],
  trading: [
    { title: 'Bitcoin', prompt: 'Give me the latest Bitcoin market update and price' },
    { title: 'Gold Rate', prompt: 'Give me the latest gold market update and news' },
    { title: 'Learn Basics', prompt: 'Explain support and resistance in simple words' },
  ],
  assistant: [
    { title: 'Today List', prompt: 'Show my to-do list and reminders for today' },
    { title: 'Add Reminder', prompt: 'Remind me to drink water in 30 minutes' },
    { title: 'Add To-do', prompt: 'Add to my to-do list: check emails' },
  ],
  automation: [
    { title: 'Auto Summary', prompt: 'Add a short summary after every answer' },
    { title: 'Notes Format', prompt: 'Turn my notes into headings and bullet points' },
    { title: 'Short Replies', prompt: 'Keep every answer short and to the point' },
  ],
  video_gen: [
    { title: 'Cinematic', prompt: 'A cinematic sunset over snowy mountains, 8s 16:9' },
    { title: 'Futuristic', prompt: 'A neon cyberpunk street at night in rain, slow camera pan' },
  ],
  music_gen: [
    { title: 'Chill Lo-Fi', prompt: 'A relaxing lo-fi pop beat with soft piano and rain sounds' },
    { title: 'Sufi Groove', prompt: 'A soulful Sufi style acoustic beat with warm drums' },
  ],
  code_runner: [
    { title: 'Live Counter', prompt: 'Build a colorful counter and stopwatch app in HTML/JS' },
    { title: 'Quiz Game', prompt: 'Build an interactive trivia quiz webpage' },
  ],
  deep_research: [
    { title: 'Latest AI', prompt: 'Research the best free AI tools in 2026 and their benefits' },
    { title: 'Solar Guide', prompt: 'Research a complete home solar panel setup guide' },
  ],
  pdf_chat: [
    { title: 'Summarize', prompt: 'Summarize this file in simple English' },
    { title: 'Key Points', prompt: 'Extract the 5 most important points from this document' },
  ],
  voice: [],
};

const SUBTITLE_BY_MODE: Partial<Record<AppMode, string>> = {
  chat: '',
  app: 'Describe your app to generate a working live preview and downloadable HTML file',
  website: 'Describe your website to design a responsive live preview you can copy or download',
  game: 'Tap a game idea or describe your own to play immediately on mobile and keyboard',
  model3d: 'Describe an object to generate a rotating 3D preview',
  trading: 'Market info, prices, and news in English (not financial advice)',
  assistant: 'Personal assistant with reminders, to-do list, and saved memory',
  automation: 'Create rules for repeated tasks inside this app and toggle them ON/OFF',
  video_gen: 'Describe your 8-second 16:9 or 9:16 video scene (free Agnes AI video)',
  music_gen: 'Free English music prompt, lyrics, and built-in drum beat player',
  code_runner: 'Write or describe code to run it live in the HTML preview iframe',
  deep_research: 'Detailed research with Google Search and source links in English',
  pdf_chat: 'Upload a PDF, TXT, or image (up to 10MB) and ask questions about it',
  voice: 'Generate natural voices with XAVROX Voiceover Generator',
};

export function WelcomeScreen({
  mode,
  compact = false,
  onSelectPrompt,
  onSelectImagePrompt,
}: WelcomeScreenProps) {
  const [spinCount, setSpinCount] = useState(0);
  const prompts = PROMPTS_BY_MODE[mode] || [];
  const isChatMode = mode === 'chat';

  return (
    <div className="relative flex min-h-full w-full flex-col items-center justify-center overflow-hidden">
      {/* Subtle Ambient Background: faint dot grid + soft teal & grey drifting blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        <div className="xavrox-dot-grid absolute inset-0 opacity-75" />
        <div className="animate-blob-a absolute -top-24 left-[8%] h-72 w-72 rounded-full bg-[#0d9488]/10 blur-3xl dark:bg-[#0d9488]/15" />
        <div className="animate-blob-b absolute top-1/3 right-[6%] h-64 w-64 rounded-full bg-slate-300/35 blur-3xl dark:bg-slate-600/15" />
        <div className="animate-blob-a absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#0d9488]/8 blur-3xl dark:bg-[#0d9488]/12" />
      </div>

      <div
        className={`relative z-10 mx-auto flex w-full flex-col items-center justify-center px-4 sm:px-6 ${
          compact ? 'max-w-xl py-6' : 'max-w-2xl py-8'
        }`}
      >
        <div className="flex flex-col items-center text-center">
          {/* Floating CSS/SVG Logo with Soft Circular Radial Teal Glow & Tap-to-Spin */}
          <button
            type="button"
            onClick={() => setSpinCount((c) => c + 1)}
            aria-label="Animate XAVROX AI logo"
            className="animate-logo-breath group relative mb-3 flex cursor-pointer items-center justify-center rounded-full p-3 focus-visible:outline-2 focus-visible:outline-[#0d9488]"
          >
            <span
              aria-hidden="true"
              style={{
                background:
                  'radial-gradient(circle, rgba(13, 148, 136, 0.34) 0%, rgba(13, 148, 136, 0.14) 48%, transparent 74%)',
              }}
              className="animate-logo-glow pointer-events-none absolute -inset-3 rounded-full blur-2xl"
            />
            <div className="animate-logo-float relative">
              <div
                key={spinCount}
                className={spinCount > 0 ? 'animate-logo-spin-once' : ''}
              >
                <XavroxLogo size={110} />
              </div>
            </div>
          </button>

          {isChatMode ? (
            <div className="flex flex-col items-center text-center">
              <h1 className="font-display animate-welcome-heading text-[28px] font-bold leading-tight tracking-tight text-neutral-950 dark:text-white">
                Hello, I am{' '}
                <span className="xavrox-heading-gradient-shine font-bold tracking-[1px]">
                  XAVROX AI
                </span>
              </h1>

              <div className="animate-badge-fade mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#0d9488]/30 bg-[#0d9488]/10 px-3.5 py-1.5 text-[13px] font-medium text-[#0d9488] shadow-xs dark:border-teal-500/30 dark:bg-teal-950/40 dark:text-[#2dd4bf]">
                <span role="img" aria-label="crown" className="text-sm">👑</span>
                <span>Built by Mr. Arbab</span>
              </div>

              <p className="animate-badge-fade mt-3 text-[16px] text-neutral-600 dark:text-slate-300">
                How can I help you today?
              </p>

              <div className="animate-badge-fade mt-1.5">
                <TypingRotator />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <h1 className="sr-only">XAVROX AI CHAT</h1>
              <p className="animate-subtitle mt-2 max-w-md text-sm leading-relaxed text-neutral-600 dark:text-slate-400">
                {SUBTITLE_BY_MODE[mode]}
              </p>
            </div>
          )}
        </div>

        <div
          className={`mt-6 grid w-full grid-cols-1 gap-3 ${
            compact ? '' : 'sm:grid-cols-2'
          }`}
        >
          {prompts.map((item, idx) => {
            const rtl = isRtlText(item.prompt);
            const cardAnimClass =
              idx === 0
                ? 'animate-card-1'
                : idx === 1
                  ? 'animate-card-2'
                  : idx === 2
                    ? 'animate-card-3'
                    : idx === 3
                      ? 'animate-card-4'
                      : 'animate-card-5';
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  if (item.action === 'images' && onSelectImagePrompt) {
                    onSelectImagePrompt(item.prompt);
                  } else {
                    onSelectPrompt(item.prompt);
                  }
                }}
                className={`group flex min-h-[76px] cursor-pointer flex-col justify-between rounded-[20px] border border-neutral-200/90 bg-white/95 p-4 text-left shadow-[0_4px_18px_rgba(15,23,42,0.04)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-[#0d9488]/60 hover:bg-white hover:shadow-[0_8px_24px_rgba(13,148,136,0.1)] active:scale-[0.97] active:border-[#0d9488] active:shadow-[0_0_0_3px_rgba(13,148,136,0.2)] focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#131c2e] dark:shadow-[0_6px_22px_rgba(0,0,0,0.28)] dark:hover:border-[#0d9488]/70 dark:hover:bg-[#182338] dark:active:border-[#0d9488] ${cardAnimClass}`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#0d9488] dark:text-[#2dd4bf]">
                    {item.title}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0d9488] dark:text-slate-400 dark:group-hover:text-[#2dd4bf]" />
                </div>
                <p
                  dir={rtl ? 'rtl' : 'ltr'}
                  className={`mt-1.5 line-clamp-2 w-full text-[13.5px] text-neutral-800 dark:text-slate-100 ${
                    rtl ? 'font-urdu text-right leading-relaxed' : 'text-left leading-snug'
                  }`}
                >
                  {item.prompt}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
