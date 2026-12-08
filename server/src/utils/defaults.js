// Sensible starter content so a new event already has a complete landing page
// and registration form; the organizer edits, removes or reorders them in the
// builder. Used by event creation and by the seed script.
function defaultSections(eventName) {
  return [
    { type: 'about', title: 'About the Event', body: `Welcome to ${eventName}. Join us for a day of learning, networking and hands-on sessions.`, visible: true, order: 0, items: [] },
    { type: 'schedule', title: 'Event Schedule', body: '', visible: true, order: 1, items: [
      { title: 'Registrations open', subtitle: '09:00 AM', text: 'Check in and collect your badge.' },
      { title: 'Opening session', subtitle: '10:00 AM', text: 'Welcome address and keynote.' },
      { title: 'Closing session', subtitle: '04:00 PM', text: 'Wrap-up and vote of thanks.' },
    ] },
    { type: 'speakers', title: 'Speakers & Guests', body: '', visible: true, order: 2, items: [
      { title: 'Keynote Speaker', subtitle: 'Guest of Honour', text: 'To be announced.' },
    ] },
    { type: 'sponsors', title: 'Our Sponsors', body: '', visible: true, order: 3, items: [] },
    { type: 'venue', title: 'Venue Details', body: 'Venue details will be shared here.', visible: true, order: 4, items: [] },
    { type: 'faqs', title: 'Frequently Asked Questions', body: '', visible: true, order: 5, items: [
      { title: 'Is registration free?', subtitle: '', text: 'Yes, all registrations for this event are free.' },
      { title: 'Will I get a certificate?', subtitle: '', text: 'Certificates are shared with attendees after the event.' },
    ] },
    { type: 'contact', title: 'Contact Information', body: 'Reach out to the organizers for any questions.', visible: true, order: 6, items: [] },
  ];
}

// Default registration form: name/email/phone are the core required fields;
// the rest are common optional ones the organizer can keep or remove.
function defaultFormFields() {
  return [
    { key: 'name', label: 'Full Name', type: 'short_text', required: true, placeholder: 'Your full name', order: 0, options: [] },
    { key: 'email', label: 'Email', type: 'email', required: true, placeholder: 'you@example.com', order: 1, options: [] },
    { key: 'phone', label: 'Phone', type: 'phone', required: true, placeholder: '10-digit mobile number', order: 2, options: [] },
    { key: 'college', label: 'College / University', type: 'short_text', required: false, placeholder: 'Your college name', order: 3, options: [] },
    { key: 'course', label: 'Course / Branch', type: 'short_text', required: false, placeholder: 'e.g. B.Tech CSE', order: 4, options: [] },
    { key: 'year', label: 'Year of Study', type: 'dropdown', required: false, placeholder: '', order: 5, options: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduate'] },
    { key: 'gender', label: 'Gender', type: 'radio', required: false, placeholder: '', order: 6, options: ['Female', 'Male', 'Prefer not to say'] },
  ];
}

function defaultTickets() {
  return [
    {
      name: 'General',
      description: 'General admission',
      quantity: 100,
      price: 0,
      maxPerOrder: 5,
      isHidden: false,
      sortOrder: 0,
    },
  ];
}

module.exports = { defaultSections, defaultFormFields, defaultTickets };
