import { mount } from '@petal/app';
import '@petal/app/styles.css';
import { webPlatform } from './platform';

void mount(document.getElementById('root')!, webPlatform);
