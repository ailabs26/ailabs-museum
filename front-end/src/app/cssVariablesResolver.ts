import type { CSSVariablesResolver } from '@mantine/core';

export const auraCssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: {
    '--mantine-color-body': '#f4efe5',
    '--mantine-color-text': '#27221c',
    '--mantine-color-dimmed': '#60584d',
    '--mantine-color-default': '#fffaf1',
    '--mantine-color-default-border': '#d5c8b5',
  },
  dark: {
    '--mantine-color-body': '#201e1b',
    '--mantine-color-text': '#f5ede0',
    '--mantine-color-dimmed': '#c1b5a5',
    '--mantine-color-default': '#2a2620',
    '--mantine-color-default-border': '#53463a',
  },
});
