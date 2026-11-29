// ============================================================================
// PUBLICATIONS GALLERY DATA (Museum Exhibition Catalog)
// Sourced from SNU 3D Vision Lab (https://3d.snu.ac.kr/publications/)
// ----------------------------------------------------------------------------
// Adding future publications:
//   - mediaType: 'image' -> set mediaSrc: './assets/publications/your_teaser.png' (or .gif)
//   - mediaType: 'video' -> set mediaSrc: './assets/publications/your_teaser.mp4' (auto-loops muted!)
//   - aspect: width/height ratio of the teaser (e.g. 4 / 3, 16 / 9, 16 / 10)
// ============================================================================

const catalog = [
  {
    id: 'stepcontrol',
    hidden: true,
    title: 'StepControl: Long-Horizon Human Motion Generation from Foot-Contact Schedules',
    authors: [
      'Hojun Jang',
      'Jinseok Bae',
      'Donggeun Lim',
      'Taesun Kim',
      'Seungbin Jeong',
      'Younghwan Lee',
      'Yong Seok Kim',
      'Young Min Kim',
    ],
    venue: 'IEEE Winter Conference on Applications of Computer Vision (WACV)',
    year: '2027',
    note: 'Autoregressive diffusion framework for generating physically coherent, long-horizon human motions strictly conditioned on temporal foot-contact schedules.',
    mediaType: 'image',
    mediaSrc: './assets/publications/stepcontrol.gif',
    aspect: 4 / 3,
    frameStyle: 'ebony',
    links: [
      { label: 'Project Page', href: 'https://hojunjang17.github.io/StepControl/' },
    ],
  },
  {
    id: 'adaptive-reference-refinement',
    title: 'Adaptive Reference Refinement for Physics-based Motion Retargeting',
    authors: ['Seungbin Jeong', 'Young Min Kim'],
    venue: 'Computer Graphics Forum (Pacific Graphics)',
    year: '2026',
    note: 'Dynamically refines retargeted motion trajectories to bridge morphology, mass, and torque discrepancies for physically plausible RL motion control.',
    mediaType: 'image',
    mediaSrc: './assets/publications/adaptive-reference-refinement.gif',
    aspect: 4 / 3,
    frameStyle: 'walnut',
    links: [
      { label: 'Project Page', href: 'https://seungbinjeong.github.io/adaptive-reference-refinement/' },
    ],
  },
];

export const PUBLICATIONS = catalog.filter(publication => !publication.hidden);
