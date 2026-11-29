import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ChallengeFlow } from './components/ChallengeFlow';

export default function App() {
  return (
    <ErrorBoundary>
      <ChallengeFlow />
    </ErrorBoundary>
  );
}
