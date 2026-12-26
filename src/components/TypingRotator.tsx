import { useEffect, useState } from 'react';

const PHRASES = [
  'Ask me anything...',
  'Build an app...',
  'Create an image...',
  'Make a website...',
  'Generate a video...',
  'Build a 3D model...',
];

/**
 * Rotating typing line that types and deletes phrases one by one in a loop
 * with typing speed 60ms, pause 1.5s, deleting speed 30ms, and a blinking cursor.
 */
export function TypingRotator() {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [displayedText, setDisplayedText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const currentPhrase = PHRASES[phraseIdx % PHRASES.length];
    let timer: ReturnType<typeof setTimeout>;

    if (!isDeleting) {
      if (displayedText.length < currentPhrase.length) {
        timer = setTimeout(() => {
          setDisplayedText(currentPhrase.slice(0, displayedText.length + 1));
        }, 60);
      } else {
        // Pause before deleting
        timer = setTimeout(() => {
          setIsDeleting(true);
        }, 1500);
      }
    } else {
      if (displayedText.length > 0) {
        timer = setTimeout(() => {
          setDisplayedText(currentPhrase.slice(0, displayedText.length - 1));
        }, 30);
      } else {
        setIsDeleting(false);
        setPhraseIdx((prev) => prev + 1);
      }
    }

    return () => clearTimeout(timer);
  }, [displayedText, isDeleting, phraseIdx]);

  return (
    <div className="mt-1 flex items-center justify-center text-[15px] font-medium text-[#0d9488] dark:text-[#2dd4bf]">
      <span>{displayedText}</span>
      <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-full bg-[#0d9488] dark:bg-[#2dd4bf]" />
    </div>
  );
}
