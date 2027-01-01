import React from 'react';

// Light backgrounds with dark text; each pair meets WCAG AA contrast.
const TONES = {
  gray: 'bg-gray-100 text-gray-800 border-gray-200',
  blue: 'bg-blue-50 text-blue-900 border-blue-200',
  green: 'bg-green-50 text-green-900 border-green-200',
  yellow: 'bg-yellow-50 text-yellow-900 border-yellow-200',
  orange: 'bg-orange-50 text-orange-900 border-orange-200',
  red: 'bg-red-50 text-red-900 border-red-200',
  purple: 'bg-purple-50 text-purple-900 border-purple-200',
};

const Badge = ({ tone = 'gray', children }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${TONES[tone] || TONES.gray}`}>
    {children}
  </span>
);

export default Badge;
