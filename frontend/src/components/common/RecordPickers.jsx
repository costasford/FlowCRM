import React from 'react';
import SearchSelect from './SearchSelect';
import { contactsAPI, propertiesAPI } from '../../utils/api';
import { CONTACT_TYPE_LABELS, formatAddress } from '../../utils/format';

const PICKER_LIMIT = 20;
const withSearch = (params, term) => (term ? { ...params, search: term } : params);

/** Choose a contact. `type` limits it to one kind, e.g. "vendor". Other props: see SearchSelect. */
export const ContactPicker = ({ type, ...props }) => (
  <SearchSelect
    search={async (term) => (await contactsAPI.getAll(withSearch({ limit: PICKER_LIMIT, ...(type && { type }) }, term))).contacts || []}
    getDetail={(contact) => [!type && CONTACT_TYPE_LABELS[contact.type], contact.companyName].filter(Boolean).join(' · ')}
    placeholder="Type a name to search…"
    {...props}
  />
);

/** Choose a property. Props: see SearchSelect. */
export const PropertyPicker = (props) => (
  <SearchSelect
    search={async (term) => (await propertiesAPI.getAll(withSearch({ limit: PICKER_LIMIT }, term))).properties || []}
    getDetail={formatAddress}
    placeholder="Type a name or street to search…"
    {...props}
  />
);
