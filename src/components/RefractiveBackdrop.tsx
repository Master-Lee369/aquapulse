import React, { useState } from 'react';

const CAUSTIC_BUBBLES_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrAvS04jWtkzFccJTSstxhLtikO9S5oGopj4gq-nzHzbSr1LPG2wgt9viaxiJsLH2VgeS6q4lGKZ_ekFAKBLUbx0HfaZ8MjdfgiqU0UxRZ_eICdZrF1U22ExHL1Gy2HwWnl_4jjC_GxjK42XWy8c31j8bV9DH2baVDmZEt04IkSDjAgp9uiT--c-iMIxw_mEL8B6ozibptxqcGVrlpBz3O8oAnf2L7Ysg3D0r-aaTvgu5JlmBmR-XA';

interface RefractiveBackdropProps {
  children: React.ReactNode;
}

export const RefractiveBackdrop: React.FC<RefractiveBackdropProps> = ({ children }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <main className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-deep-teal via-deep-teal-dark to-vibrant-aqua p-4 md:p-8">
      {!imgError && (
        <img
          src={CAUSTIC_BUBBLES_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35 mix-blend-screen"
        />
      )}

      {/* Slow-Moving Organic Glass Bubbles */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full border border-light-aqua/30 bg-light-aqua/10 backdrop-blur-md bubble-float-1"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-28 -right-20 w-[440px] h-[440px] rounded-full border border-on-deep-teal/25 bg-vibrant-aqua/20 backdrop-blur-md bubble-float-2"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-1/4 right-1/4 w-36 h-36 rounded-full border border-on-deep-teal/20 bg-on-deep-teal/10 backdrop-blur-sm bubble-float-1"
        aria-hidden="true"
      />

      {children}
    </main>
  );
};
