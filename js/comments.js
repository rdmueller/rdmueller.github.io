/**
 * LinkedWild Comments — fetches from GitHub Discussions REST API.
 * Falls back to the post's own file content/comments/<slug>.json if the API fails.
 * Who the characters are says data/characters.json.
 * Version: 3.1.0
 */
(function() {
    'use strict';

    var container = document.getElementById('character-comments');
    if (!container) return;

    var pathname = window.location.pathname;
    var segments = pathname.replace(/\/+$/, '').split('/');
    var slug = segments[segments.length - 1].replace(/\.html$/, '');
    if (!slug) return;

    var parts = pathname.split('/').filter(function(p) { return p.length > 0; });
    var depth = parts.length - 1;
    var basePath = '';
    for (var i = 0; i < depth; i++) basePath += '../';
    if (basePath === '') basePath = './';

    var REPO = 'rdmueller/rdmueller.github.io';
    var CHARACTER_BOT = 'raifdmueller';
    // name -> character, for comments from the API; id -> character, for the post's own file.
    var CHARACTERS = {};
    var CHARACTER_BY_ID = {};

    var titleWithHtml = 'pages/blog/' + slug + '.html';
    var titleWithout = 'pages/blog/' + slug;

    fetch(basePath + 'data/characters.json')
        .then(function(r) {
            if (!r.ok) throw new Error('No characters');
            return r.json();
        })
        // Without the characters the comments still show, under the name the source gives.
        .catch(function() { return []; })
        .then(function(characters) {
            characters.forEach(function(character) {
                CHARACTERS[character.name] = character;
                CHARACTER_BY_ID[character.id] = character;
            });
            return fetch(basePath + 'data/discussions.json');
        })
        .then(function(r) { return r.json(); })
        .then(function(mapping) {
            var num = mapping[titleWithHtml] || mapping[titleWithout];
            if (!num) throw new Error('No discussion for ' + slug);
            return fetchDiscussion(num);
        })
        .catch(function(err) {
            if (container.children.length === 0) {
                return fetchFromJSON();
            }
        })
        .catch(function() { /* silent */ });

    function fetchDiscussion(number) {
        return fetch('https://api.github.com/repos/' + REPO + '/discussions/' + number + '/comments?per_page=100')
            .then(function(r) {
                if (!r.ok) throw new Error('API error');
                return r.json();
            })
            .then(function(comments) {
                if (!comments.length) throw new Error('No comments');
                renderComments(comments, number);
            });
    }

    function detectCharacter(login, body) {
        if (login !== CHARACTER_BOT) return null;
        var firstLine = body.split('\n')[0].trim();
        for (var name in CHARACTERS) {
            if (firstLine.indexOf(name) !== -1) {
                var text = body.substring(body.indexOf('\n') + 1).trim();
                return { name: name, char: CHARACTERS[name], text: text };
            }
        }
        return null;
    }

    function cleanText(text) {
        return text
            .replace(/<img[^>]*>/g, '')
            .replace(/\*\*[^*]+\*\*\s*·\s*\*[^*]+\*/g, '')
            .replace(/_[^_]*liked this_/g, '')
            .replace(/^[\s\n]+/, '')
            .replace(/\s*[🐾🐈‍⬛🕊️🐕🐿️]\s*$/g, '')
            .trim();
    }

    function renderComments(comments, discussionNumber) {
        var topLevel = [];
        var replies = {};

        comments.forEach(function(c) {
            if (c.parent_id) {
                if (!replies[c.parent_id]) replies[c.parent_id] = [];
                replies[c.parent_id].push(c);
            } else {
                topLevel.push(c);
            }
        });

        var fragment = document.createDocumentFragment();
        topLevel.forEach(function(comment) {
            var el = createComment(comment, false);
            if (el) fragment.appendChild(el);
            var children = replies[comment.id] || [];
            children.forEach(function(reply) {
                var replyEl = createComment(reply, true);
                if (replyEl) fragment.appendChild(replyEl);
            });
        });

        container.appendChild(fragment);

        var link = document.createElement('a');
        link.href = 'https://github.com/' + REPO + '/discussions/' + discussionNumber;
        link.target = '_blank';
        link.rel = 'noopener';
        link.className = 'comment-discussion-link';
        link.textContent = 'Join the discussion on GitHub';
        container.parentNode.appendChild(link);
    }

    function createComment(comment, isReply) {
        var user = comment.user || {};
        var login = user.login || 'unknown';
        var body = comment.body || '';
        var detected = detectCharacter(login, body);

        var displayName, avatarSrc, role, text;
        if (detected) {
            displayName = detected.name;
            avatarSrc = basePath + detected.char.avatar;
            role = detected.char.role;
            text = cleanText(detected.text);
        } else {
            displayName = login;
            avatarSrc = user.avatar_url || '';
            role = '';
            text = cleanText(body);
        }

        if (!text) return null;

        var div = document.createElement('div');
        div.className = isReply ? 'comment comment-reply' : 'comment';

        var avatarDiv = document.createElement('div');
        avatarDiv.className = 'comment-avatar';
        var img = document.createElement('img');
        img.src = avatarSrc;
        img.alt = displayName;
        avatarDiv.appendChild(img);

        var bodyDiv = document.createElement('div');
        bodyDiv.className = 'comment-body';

        var headerDiv = document.createElement('div');
        headerDiv.className = 'comment-header';
        var strong = document.createElement('strong');
        strong.className = 'comment-author';
        strong.textContent = displayName;
        headerDiv.appendChild(strong);
        if (role) {
            var span = document.createElement('span');
            span.className = 'comment-role';
            span.textContent = role;
            headerDiv.appendChild(span);
        }

        var p = document.createElement('p');
        p.textContent = text;

        bodyDiv.appendChild(headerDiv);
        bodyDiv.appendChild(p);

        if (comment.html_url) {
            var replyLink = document.createElement('a');
            replyLink.href = comment.html_url;
            replyLink.target = '_blank';
            replyLink.rel = 'noopener';
            replyLink.className = 'comment-reply-btn';
            replyLink.textContent = 'Reply';
            bodyDiv.appendChild(replyLink);
        }

        div.appendChild(avatarDiv);
        div.appendChild(bodyDiv);
        return div;
    }

    function fetchFromJSON() {
        return fetch(basePath + 'content/comments/' + slug + '.json')
            .then(function(r) {
                // A post without comments has no file.
                return r.ok ? r.json() : [];
            })
            .then(function(comments) {
                if (!comments.length) return;
                var fragment = document.createDocumentFragment();
                comments.forEach(function(c) {
                    fragment.appendChild(buildFallback(c, false));
                    (c.replies || []).forEach(function(r) {
                        fragment.appendChild(buildFallback(r, true));
                    });
                });
                container.appendChild(fragment);
            });
    }

    function buildFallback(c, isReply) {
        var character = CHARACTER_BY_ID[c.author] || { name: c.author, avatar: '', role: '' };
        var div = document.createElement('div');
        div.className = isReply ? 'comment comment-reply' : 'comment';

        var avatarDiv = document.createElement('div');
        avatarDiv.className = 'comment-avatar';
        if (character.avatar) {
            var img = document.createElement('img');
            img.src = basePath + character.avatar;
            img.alt = character.name;
            avatarDiv.appendChild(img);
        }

        var bodyDiv = document.createElement('div');
        bodyDiv.className = 'comment-body';
        var headerDiv = document.createElement('div');
        headerDiv.className = 'comment-header';
        var strong = document.createElement('strong');
        strong.className = 'comment-author';
        strong.textContent = character.name;
        var span = document.createElement('span');
        span.className = 'comment-role';
        span.textContent = c.role || character.role;
        headerDiv.appendChild(strong);
        headerDiv.appendChild(span);
        var p = document.createElement('p');
        p.textContent = c.text;
        bodyDiv.appendChild(headerDiv);
        bodyDiv.appendChild(p);

        if (c.likes && c.likes.length) {
            var likesDiv = document.createElement('div');
            likesDiv.className = 'comment-likes';
            likesDiv.textContent = c.likes.join(', ') + ' liked this';
            bodyDiv.appendChild(likesDiv);
        }

        div.appendChild(avatarDiv);
        div.appendChild(bodyDiv);
        return div;
    }
})();
