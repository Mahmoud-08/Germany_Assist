import { Link } from 'react-router';
import { useShortlist } from '../lib/shortlist';

export function ChecklistLink() {
  const { ids } = useShortlist();
  return <Link to="/checklist">Checklist ({ids.length})</Link>;
}
