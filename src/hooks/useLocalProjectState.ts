import {accountStorageKey} from '../lib/workspaceAccount';
import {projectConstructionPreferences} from '../lib/constructionPreferences';
import { useEffect, useState } from 'react';
import { ServiceDefinition } from '../data/services';

export function useLocalProjectState(service: ServiceDefinition, preferences?:Record<string,string|number|boolean>) {
  const storageKey = accountStorageKey(`sns-takeoff:${service.slug}`);
  const [values, setValues] = useState<Record<string, string | number | boolean>>(() => {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      try {
        return { ...service.defaults, ...JSON.parse(raw) };
      } catch {
        return service.defaults;
      }
    }
    return service.slug==='decks'||service.slug==='wooden-structures'?{...service.defaults,...projectConstructionPreferences(preferences)}:service.defaults;
  });

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(values));
  }, [storageKey, values]);

  return { values, setValues };
}
