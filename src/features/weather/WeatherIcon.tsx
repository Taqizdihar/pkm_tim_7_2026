import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun,
  Cloudy, HelpCircle, Moon, Sun,
} from 'lucide-react';
import type { WeatherCondition } from './types.ts';

const icons = {
  clear: Sun,
  'partly-cloudy': CloudSun,
  overcast: Cloudy,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  'freezing-drizzle': CloudDrizzle,
  rain: CloudRain,
  'freezing-rain': CloudRain,
  snow: CloudSnow,
  'rain-showers': CloudRain,
  'snow-showers': CloudSnow,
  thunderstorm: CloudLightning,
  unknown: HelpCircle,
};

export function WeatherIcon({ condition, isDay, size = 24 }: {
  condition?: WeatherCondition;
  isDay?: boolean | null;
  size?: number;
}) {
  const Icon = condition === 'clear' && isDay === false ? Moon :
    condition === 'partly-cloudy' && isDay === false ? CloudMoon : condition ? icons[condition] ?? HelpCircle : Cloud;
  return <Icon size={size} aria-hidden="true" />;
}
