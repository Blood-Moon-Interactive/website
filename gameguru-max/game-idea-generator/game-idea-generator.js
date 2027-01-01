// Game Idea Generator v2 for Blood Moon Interactive
// Plain browser JavaScript. No accounts, no server, no external libraries.
//
// Features:
// - Filters built from the real idea data, with a live match count.
// - Saved ideas shortlist in browser storage (this browser and device only).
// - Share links: ?idea=<id> reopens the same idea. Bad links show a message.
// - Export: printable brief (Print / Save as PDF) and a plain-text download.

(function () {
    'use strict';

    var DATA_FILES = ['ideas-beginner.json', 'ideas-intermediate.json', 'ideas-advanced.json'];
    var STORAGE_KEY = 'bmi_idea_generator_saved_v1';

    var gameIdeas = [];
    var ideasById = new Map();
    var currentIdea = null;
    var savedIds = [];
    var storageOk = true;

    function $(id) {
        return document.getElementById(id);
    }

    function titleCase(text) {
        return String(text || '')
            .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }

    function showAlert(message) {
        var el = $('pageAlert');
        el.textContent = message;
        el.classList.remove('d-none');
    }

    function hideAlert() {
        var el = $('pageAlert');
        el.classList.add('d-none');
        el.textContent = '';
    }

    function setStatus(message) {
        $('actionStatus').textContent = message;
    }

    function slugify(text) {
        var s = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        return s.slice(0, 60) || 'game-idea';
    }

    // ------------------------------------------------------------ loading

    function loadGameIdeas() {
        return Promise.all(DATA_FILES.map(function (file) {
            return fetch(file).then(function (response) {
                if (!response.ok) {
                    throw new Error(file + ' returned HTTP ' + response.status);
                }
                return response.json();
            }).then(function (data) {
                return { file: file, data: data };
            });
        })).then(function (datasets) {
            gameIdeas = [];
            ideasById.clear();
            datasets.forEach(function (entry) {
                var level = String(
                    entry.data.complexity ||
                    entry.file.replace('ideas-', '').replace('.json', '')
                ).toLowerCase();
                (entry.data.ideas || []).forEach(function (idea, index) {
                    var item = Object.assign({}, idea, {
                        complexity: level,
                        id: level + '-' + (index + 1)
                    });
                    gameIdeas.push(item);
                    ideasById.set(item.id, item);
                });
            });
        });
    }

    function genreOf(idea) {
        return String(idea.genre || 'other').toLowerCase();
    }

    function populateGenreFilter() {
        var select = $('genreFilter');
        var counts = new Map();
        gameIdeas.forEach(function (idea) {
            var g = genreOf(idea);
            counts.set(g, (counts.get(g) || 0) + 1);
        });
        var genres = Array.from(counts.keys()).sort(function (a, b) {
            return (counts.get(b) - counts.get(a)) || a.localeCompare(b);
        });
        select.textContent = '';
        select.appendChild(new Option('Any Genre', ''));
        genres.forEach(function (g) {
            select.appendChild(new Option(titleCase(g) + ' (' + counts.get(g) + ')', g));
        });
    }

    function filteredIdeas() {
        var genre = $('genreFilter').value;
        var complexity = $('complexityFilter').value;
        return gameIdeas.filter(function (idea) {
            var genreOk = !genre || genreOf(idea) === genre;
            var levelOk = !complexity || idea.complexity === complexity;
            return genreOk && levelOk;
        });
    }

    function updateMatchCount() {
        var list = filteredIdeas();
        var total = gameIdeas.length;
        var parts = [];
        if ($('genreFilter').value) {
            parts.push(titleCase($('genreFilter').value));
        }
        if ($('complexityFilter').value) {
            parts.push(titleCase($('complexityFilter').value));
        }
        var text;
        if (list.length === total) {
            text = total + ' ideas available';
        } else {
            text = list.length + ' of ' + total + ' ideas match';
            if (parts.length) {
                text += ' (' + parts.join(', ') + ')';
            }
        }
        $('matchCount').textContent = text;
    }

    // ----------------------------------------------------------- display

    function badgeClass(complexity) {
        switch (complexity) {
            case 'beginner':
                return 'bg-success';
            case 'intermediate':
                return 'bg-warning text-dark';
            case 'advanced':
                return 'bg-danger';
            default:
                return 'bg-secondary';
        }
    }

    function fillList(ul, items, iconClass) {
        ul.textContent = '';
        var list = Array.isArray(items) ? items : [];
        if (!list.length) {
            var empty = document.createElement('li');
            empty.className = 'text-muted fst-italic';
            empty.textContent = 'Not provided for this idea.';
            ul.appendChild(empty);
            return;
        }
        list.forEach(function (text) {
            var li = document.createElement('li');
            var icon = document.createElement('i');
            icon.className = 'bi ' + iconClass + ' me-2';
            icon.setAttribute('aria-hidden', 'true');
            li.appendChild(icon);
            li.appendChild(document.createTextNode(String(text)));
            ul.appendChild(li);
        });
    }

    function baseUrl() {
        var url = new URL(window.location.href);
        url.search = '';
        url.hash = '';
        return url.toString();
    }

    function buildShareUrl(ideaId) {
        var url = new URL(window.location.href);
        url.hash = '';
        url.searchParams.set('idea', ideaId);
        return url.toString();
    }

    function displayGameIdea(idea) {
        currentIdea = idea;
        hideAlert();
        $('noMatch').style.display = 'none';

        $('ideaTitle').textContent = idea.title;
        $('ideaGenre').textContent = titleCase(idea.genre || 'other');
        var badge = $('ideaComplexity');
        badge.textContent = titleCase(idea.complexity);
        badge.className = 'badge ' + badgeClass(idea.complexity);

        $('ideaDescription').textContent = idea.description || 'Not provided for this idea.';
        fillList($('coreMechanics'), idea.coreMechanics, 'bi-check-circle text-success');
        fillList($('suggestedMechanics'), idea.suggestedMechanics, 'bi-puzzle text-primary');
        $('developmentTips').textContent = idea.developmentTips || 'Not provided for this idea.';

        var shareUrl = buildShareUrl(idea.id);
        $('shareLink').value = shareUrl;
        try {
            window.history.replaceState(null, '', shareUrl);
        } catch (e) {
            // Some browsers limit history changes on file:// pages. The share link still works.
        }

        setStatus('');
        updateSaveButton();
        $('ideaDisplay').style.display = 'block';
    }

    function showNoMatches() {
        var box = $('noMatch');
        box.textContent = '';

        var heading = document.createElement('h5');
        heading.textContent = 'No exact matches found';
        box.appendChild(heading);

        var line1 = document.createElement('p');
        line1.textContent = 'No ideas match the current filters.';
        box.appendChild(line1);

        var genreNames = Array.from(new Set(gameIdeas.map(function (idea) {
            return titleCase(idea.genre || 'other');
        }))).sort();
        var line2 = document.createElement('p');
        line2.className = 'mb-2';
        line2.textContent = 'Available genres: ' + genreNames.join(', ') + '.';
        box.appendChild(line2);

        var line3 = document.createElement('p');
        line3.className = 'mb-3';
        line3.textContent = 'Available complexity levels: Beginner, Intermediate, Advanced.';
        box.appendChild(line3);

        var clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'btn btn-primary';
        clear.textContent = 'Clear filters';
        clear.addEventListener('click', function () {
            $('genreFilter').value = '';
            $('complexityFilter').value = '';
            updateMatchCount();
            box.style.display = 'none';
        });
        box.appendChild(clear);

        $('ideaDisplay').style.display = 'none';
        box.style.display = 'block';
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function generateGameIdea() {
        var list = filteredIdeas();
        if (!list.length) {
            showNoMatches();
            return;
        }
        var pool = list;
        if (list.length > 1 && currentIdea) {
            var withoutCurrent = list.filter(function (idea) { return idea.id !== currentIdea.id; });
            if (withoutCurrent.length) {
                pool = withoutCurrent;
            }
        }
        var idea = pool[Math.floor(Math.random() * pool.length)];
        displayGameIdea(idea);
        $('ideaDisplay').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // ----------------------------------------------------------- saved list

    function readSaved() {
        try {
            var raw = window.localStorage.getItem(STORAGE_KEY);
            var parsed = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(parsed)) {
                return [];
            }
            return parsed.filter(function (id) { return typeof id === 'string'; });
        } catch (e) {
            storageOk = false;
            return [];
        }
    }

    function writeSaved() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedIds));
            storageOk = true;
        } catch (e) {
            storageOk = false;
        }
        return storageOk;
    }

    function updateSaveButton() {
        var btn = $('saveIdea');
        if (!currentIdea) {
            return;
        }
        var isSaved = savedIds.indexOf(currentIdea.id) !== -1;
        btn.className = 'btn ' + (isSaved ? 'btn-outline-success' : 'btn-success');
        btn.textContent = '';
        var icon = document.createElement('i');
        icon.className = 'bi ' + (isSaved ? 'bi-bookmark-check' : 'bi-bookmark-plus') + ' me-1';
        icon.setAttribute('aria-hidden', 'true');
        btn.appendChild(icon);
        btn.appendChild(document.createTextNode(isSaved ? 'Saved (click to remove)' : 'Save idea'));
        btn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
    }

    function renderSaved() {
        var list = $('savedList');
        var note = $('savedNote');
        list.textContent = '';
        $('savedCount').textContent = String(savedIds.length);

        if (storageOk) {
            note.className = 'small text-muted';
            note.textContent = 'Saved ideas are kept in this browser on this device only. They do not follow you to other devices.';
        } else {
            note.className = 'small text-danger';
            note.textContent = 'This browser is blocking saved storage (for example, private mode). Use the share link or the download to keep an idea instead.';
        }

        if (!savedIds.length) {
            var empty = document.createElement('p');
            empty.className = 'text-muted mb-0';
            empty.textContent = 'No saved ideas yet. Generate an idea, then press "Save idea".';
            list.appendChild(empty);
            return;
        }

        savedIds.forEach(function (id) {
            var idea = ideasById.get(id);
            if (!idea) {
                return;
            }
            var row = document.createElement('div');
            row.className = 'd-flex justify-content-between align-items-center border-bottom py-2 saved-idea-item';

            var left = document.createElement('div');
            var title = document.createElement('div');
            title.className = 'fw-semibold';
            title.textContent = idea.title;
            var meta = document.createElement('div');
            meta.className = 'small text-muted';
            meta.textContent = titleCase(idea.complexity) + ' - ' + titleCase(idea.genre || 'other');
            left.appendChild(title);
            left.appendChild(meta);

            var buttons = document.createElement('div');
            buttons.className = 'd-flex gap-2 flex-shrink-0';

            var open = document.createElement('button');
            open.type = 'button';
            open.className = 'btn btn-sm btn-outline-primary';
            open.textContent = 'Open';
            open.setAttribute('aria-label', 'Open ' + idea.title);
            open.addEventListener('click', function () {
                displayGameIdea(idea);
                $('ideaDisplay').scrollIntoView({ behavior: 'smooth', block: 'start' });
            });

            var remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'btn btn-sm btn-outline-danger';
            remove.textContent = 'Remove';
            remove.setAttribute('aria-label', 'Remove ' + idea.title + ' from saved ideas');
            remove.addEventListener('click', function () {
                savedIds = savedIds.filter(function (x) { return x !== id; });
                writeSaved();
                renderSaved();
                updateSaveButton();
                setStatus('Removed "' + idea.title + '" from saved ideas.');
            });

            buttons.appendChild(open);
            buttons.appendChild(remove);
            row.appendChild(left);
            row.appendChild(buttons);
            list.appendChild(row);
        });
    }

    function toggleSave() {
        if (!currentIdea) {
            return;
        }
        var index = savedIds.indexOf(currentIdea.id);
        if (index !== -1) {
            savedIds.splice(index, 1);
            writeSaved();
            setStatus('Removed from saved ideas.');
        } else {
            savedIds.push(currentIdea.id);
            var ok = writeSaved();
            if (ok) {
                setStatus('Saved. This browser keeps it for next time.');
            } else {
                setStatus('Could not save for later: this browser blocks local storage. Use the share link or the download instead.');
            }
        }
        renderSaved();
        updateSaveButton();
    }

    // ------------------------------------------------------------ export

    function briefListLines(lines, items) {
        var list = Array.isArray(items) ? items : [];
        if (!list.length) {
            lines.push('Not provided for this idea.');
            return;
        }
        list.forEach(function (item) {
            lines.push('- ' + String(item));
        });
    }

    function buildBriefText(idea) {
        var lines = [];
        lines.push('GAME IDEA BRIEF');
        lines.push('===============');
        lines.push('');
        lines.push(String(idea.title || 'Untitled idea'));
        lines.push('Complexity: ' + titleCase(idea.complexity) + ' | Genre: ' + titleCase(idea.genre || 'other'));
        lines.push('');
        lines.push('PITCH');
        lines.push(idea.description || 'Not provided for this idea.');
        lines.push('');
        lines.push('CORE MECHANICS');
        briefListLines(lines, idea.coreMechanics);
        lines.push('');
        lines.push('SUGGESTED MECHANICS');
        briefListLines(lines, idea.suggestedMechanics);
        lines.push('');
        lines.push('DEVELOPMENT TIPS');
        lines.push(idea.developmentTips || 'Not provided for this idea.');
        lines.push('');
        lines.push('Reopen this idea online: ' + buildShareUrl(idea.id));
        lines.push('Created with the Blood Moon Interactive Game Idea Generator: ' + baseUrl());
        lines.push('');
        return lines.join('\r\n');
    }

    function downloadBrief() {
        if (!currentIdea) {
            return;
        }
        var text = buildBriefText(currentIdea);
        var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = slugify(currentIdea.title) + '-idea-brief.txt';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        setStatus('Brief downloaded as ' + link.download + '.');
    }

    function fillPrintBrief(idea) {
        var root = $('printBrief');
        root.textContent = '';

        var h1 = document.createElement('h1');
        h1.textContent = idea.title;
        root.appendChild(h1);

        var meta = document.createElement('p');
        meta.className = 'print-meta';
        meta.textContent = 'Complexity: ' + titleCase(idea.complexity) + ' | Genre: ' + titleCase(idea.genre || 'other');
        root.appendChild(meta);

        function section(heading, value) {
            var h2 = document.createElement('h2');
            h2.textContent = heading;
            root.appendChild(h2);
            if (Array.isArray(value)) {
                if (!value.length) {
                    var empty = document.createElement('p');
                    empty.textContent = 'Not provided for this idea.';
                    root.appendChild(empty);
                    return;
                }
                var ul = document.createElement('ul');
                value.forEach(function (item) {
                    var li = document.createElement('li');
                    li.textContent = String(item);
                    ul.appendChild(li);
                });
                root.appendChild(ul);
            } else {
                var p = document.createElement('p');
                p.textContent = value || 'Not provided for this idea.';
                root.appendChild(p);
            }
        }

        section('Pitch', idea.description);
        section('Core Mechanics', idea.coreMechanics);
        section('Suggested Mechanics', idea.suggestedMechanics);
        section('Development Tips', idea.developmentTips);

        var linkLine = document.createElement('p');
        linkLine.className = 'print-link';
        linkLine.textContent = 'Reopen this idea online: ' + buildShareUrl(idea.id);
        root.appendChild(linkLine);

        var source = document.createElement('p');
        source.className = 'print-source';
        source.textContent = 'Created with the Blood Moon Interactive Game Idea Generator: ' + baseUrl();
        root.appendChild(source);
    }

    function printBrief() {
        if (!currentIdea) {
            return;
        }
        fillPrintBrief(currentIdea);
        window.print();
    }

    function copyShareLink() {
        var input = $('shareLink');
        input.focus();
        input.select();
        var done = function (ok) {
            setStatus(ok ? 'Link copied.' : 'Could not copy automatically. The link is selected: press Ctrl+C to copy it.');
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(input.value).then(function () {
                done(true);
            }).catch(function () {
                var ok = false;
                try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
                done(ok);
            });
        } else {
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
            done(ok);
        }
    }

    // -------------------------------------------------------------- start

    document.addEventListener('DOMContentLoaded', function () {
        loadGameIdeas().then(function () {
            populateGenreFilter();
            savedIds = readSaved().filter(function (id) { return ideasById.has(id); });
            storageOk = true;
            renderSaved();
            updateMatchCount();

            $('genreFilter').addEventListener('change', updateMatchCount);
            $('complexityFilter').addEventListener('change', updateMatchCount);
            $('generateIdea').addEventListener('click', generateGameIdea);
            $('saveIdea').addEventListener('click', toggleSave);
            $('copyLink').addEventListener('click', copyShareLink);
            $('downloadBrief').addEventListener('click', downloadBrief);
            $('printButton').addEventListener('click', printBrief);

            var params = new URLSearchParams(window.location.search);
            var wanted = params.get('idea');
            if (wanted) {
                var idea = ideasById.get(wanted);
                if (idea) {
                    displayGameIdea(idea);
                } else {
                    showAlert('That share link does not match an idea. It may be mistyped, or the idea list may have changed. Pick an idea below instead.');
                }
            }
        }).catch(function (error) {
            console.error('Error loading game ideas:', error);
            $('matchCount').textContent = '';
            showAlert('The idea list could not be loaded. Please refresh the page. (' + error.message + ')');
        });
    });
}());
