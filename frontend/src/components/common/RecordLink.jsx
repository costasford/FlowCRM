import React from 'react';
import { Link, useLocation } from 'react-router-dom';

/**
 * A record's name, leading to its page: <RecordLink to="contacts" record={task.contact} />.
 * A deleted one has no page, so it is plain text. Shows nothing without a record.
 */
const RecordLink = ({ to, record, className = 'text-blue-600 hover:text-blue-800' }) => {
  const { pathname, search } = useLocation();
  if (!record) return null;
  const name = record.name || record.title;
  if (record.isActive === false) return <span>{name} (deleted)</span>;
  return <Link to={`/${to}/${record.id}`} state={{ from: pathname + search }} className={className}>{name}</Link>;
};

export default RecordLink;
