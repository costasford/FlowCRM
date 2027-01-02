import React from 'react';
import { Link } from 'react-router-dom';

/** A record's name, leading to its page: <RecordLink to="contacts" record={task.contact} />. Shows nothing without a record. */
const RecordLink = ({ to, record, className = 'text-blue-600 hover:text-blue-800' }) => (
  record ? <Link to={`/${to}/${record.id}`} className={className}>{record.name || record.title}</Link> : null
);

export default RecordLink;
