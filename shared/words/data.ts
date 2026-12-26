import type { WordBank, WordPack } from './bank';
import animals from './data/animals.json';
import food from './data/food.json';
import geography from './data/geography.json';
import household from './data/household.json';
import jobs from './data/jobs.json';
import movies from './data/movies.json';
import nature from './data/nature.json';
import people from './data/people.json';
import places from './data/places.json';
import sports from './data/sports.json';
import tech from './data/tech.json';
import vehicles from './data/vehicles.json';

export const wordBank: WordBank = {
  packs: [food, animals, places, jobs, sports, movies, household, geography, people, vehicles, nature, tech] as WordPack[],
};
