import React from 'react';

interface MjMonogramProps {
  size?: number;
  className?: string;
}

export const MjMonogram: React.FC<MjMonogramProps> = ({ size = 40, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="46"
        height="46"
        rx="8"
        fill="#0F3D3E"
        stroke="#B68D40"
        strokeWidth="1.5"
      />
      <rect
        x="4.5"
        y="4.5"
        width="39"
        height="39"
        rx="5"
        stroke="#B68D40"
        strokeOpacity="0.35"
        strokeWidth="0.75"
      />
      {/* Geometric M */}
      <path
        d="M11 33V15H14.2L19.5 24.4L24.8 15H27.8V33H24.7V20.5L20.3 28.2H18.7L14.1 20.5V33H11Z"
        fill="#F8F7F4"
      />
      {/* Geometric J */}
      <path
        d="M35.5 15V27.4C35.5 31.1 33.2 33.4 29.6 33.4C28.7 33.4 27.9 33.2 27.3 32.9L28 30.2C28.5 30.4 29 30.6 29.6 30.6C31.4 30.6 32.3 29.4 32.3 27.3V15H35.5Z"
        fill="#B68D40"
      />
    </svg>
  );
};
