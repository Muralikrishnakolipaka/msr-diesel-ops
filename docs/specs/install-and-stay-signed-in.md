# Install the app and stay signed in

Decision: ADR-0013.

- [x] Ticked: 7 days from last use, 90 days at most. Not ticked: 12 hours, never extended
- [x] An expired session is refused whatever its cookie says
- [x] Changing the password does not lengthen a short session
- [x] "Sign out of all devices" ends the person's sessions and trusted phones, nobody else's, and is logged
- [x] The sign-in page sends someone already signed in to their home page
- [x] Every password box a person signs in with has a Show button, and hides again on sending
- [x] The production build has a valid manifest and icons, and registers its worker under the Content-Security-Policy
- [x] With no connection a page shows "No connection"; no signed-in page is in the browser's cache storage
- [ ] Tried on a real Android phone and iPhone against the live server
