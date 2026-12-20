import '@testing-library/jest-dom/vitest';
import axios, { AxiosError } from 'axios';

// Tests never touch the network. Any request a test did not mock fails like an unreachable server (status 0).
axios.defaults.adapter = (config) =>
  Promise.reject(new AxiosError('Network is disabled in tests', AxiosError.ERR_NETWORK, config));

// jsdom does not implement scrolling.
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
