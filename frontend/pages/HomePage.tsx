import React from 'react';
import { BentoOverview } from '../features/landing/BentoOverview';
import { FourSeasons } from '../features/landing/FourSeasons';
import { HeroSection } from '../features/landing/HeroSection';
import { RedEarthStories } from '../features/landing/RedEarthStories';
import { ItineraryPlanner } from '../features/planner/ItineraryPlanner';

export const HomePage: React.FC = () => (
  <main>
    <HeroSection />
    <BentoOverview />
    <ItineraryPlanner />
    <RedEarthStories />
    <FourSeasons />
  </main>
);
