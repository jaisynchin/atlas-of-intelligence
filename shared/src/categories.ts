import type { Category, CategoryMeta } from './types';

export const CATEGORY_META: Readonly<Record<Category, CategoryMeta>> = {
  models: {
    id: 'models',
    label: 'Models',
    description: 'Foundation and frontier models that reset expectations.',
    color: '#ff5a36',
  },
  research: {
    id: 'research',
    label: 'Research',
    description: 'Papers and scientific results that changed the field.',
    color: '#4f6bff',
  },
  'open-source': {
    id: 'open-source',
    label: 'Open Source',
    description: 'Open weights and libraries anyone can build on.',
    color: '#1fa37a',
  },
  creative: {
    id: 'creative',
    label: 'Creative',
    description: 'Image, video and audio generation.',
    color: '#d946a8',
  },
  agents: {
    id: 'agents',
    label: 'Agents & Tools',
    description: 'Assistants and tools that act on our behalf.',
    color: '#f2a516',
  },
  infrastructure: {
    id: 'infrastructure',
    label: 'Infrastructure',
    description: 'Chips, protocols and platforms underneath it all.',
    color: '#13a8c4',
  },
  policy: {
    id: 'policy',
    label: 'Policy',
    description: 'Law, governance and public recognition.',
    color: '#8b6cf0',
  },
};
