// GameGuru MAX Behavior Editor JavaScript
class BehaviorEditor {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.blocks = [];
        this.connections = [];
        this.selectedBlock = null;
        this.draggedBlock = null;
        this.connectionStart = null;
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.blockCounter = 0;
        this.categories = [];
        
        this.loadCategories();
        this.initializeEventListeners();
        this.updateCodePreview();
    }

    async loadCategories() {
        try {
            const categoryFiles = [
                'categories/entity.json',
                'categories/movement.json',
                'categories/animation.json',
                'categories/sound.json',
                'categories/logic.json',
                'categories/ai.json',
                'categories/camera.json',
                'categories/weapons.json'
            ];

            for (const file of categoryFiles) {
                try {
                    const response = await fetch(file);
                    if (response.ok) {
                        const category = await response.json();
                        this.categories.push(category);
                    }
                } catch (error) {
                    console.warn(`Failed to load category file: ${file}`, error);
                }
            }

            this.populateBlockPalette();
        } catch (error) {
            console.error('Error loading categories:', error);
            // Fallback to basic categories if loading fails
            this.loadFallbackCategories();
        }
    }

    loadFallbackCategories() {
        // Fallback categories if JSON files fail to load
        this.categories = [
            {
                category: "Entity Management",
                icon: "fas fa-cube",
                color: "#007bff",
                blocks: [
                    {
                        command: "SetEntityPosition",
                        name: "Set Position",
                        icon: "fas fa-arrows-alt",
                        description: "Set the position of an entity",
                        inputs: [
                            { name: "Entity ID", type: "number", placeholder: "0", default: "0" },
                            { name: "X Position", type: "number", placeholder: "0", default: "0" },
                            { name: "Y Position", type: "number", placeholder: "0", default: "0" },
                            { name: "Z Position", type: "number", placeholder: "0", default: "0" }
                        ],
                        luaCode: "SetEntityPosition({entity}, {x}, {y}, {z})"
                    }
                ]
            }
        ];
        this.populateBlockPalette();
    }

    populateBlockPalette() {
        const palette = document.querySelector('.block-palette');
        palette.innerHTML = '';

        this.categories.forEach(category => {
            // Create category header
            const categoryHeader = document.createElement('div');
            categoryHeader.className = 'category-header';
            categoryHeader.innerHTML = `<i class="${category.icon} me-2"></i>${category.category}`;
            palette.appendChild(categoryHeader);

            // Create blocks for this category
            category.blocks.forEach(block => {
                const blockElement = this.createPaletteBlock(block, category);
                palette.appendChild(blockElement);
            });
        });

        // Re-initialize drag events for new blocks
        this.initializePaletteDragEvents();
    }

    createPaletteBlock(block, category) {
        const blockElement = document.createElement('div');
        blockElement.className = `block block-type-${category.category.toLowerCase().replace(/\s+/g, '-')}`;
        blockElement.draggable = true;
        blockElement.dataset.type = category.category.toLowerCase().replace(/\s+/g, '-');
        blockElement.dataset.command = block.command;

        // Create block header
        const header = document.createElement('div');
        header.className = 'block-header';
        header.innerHTML = `<i class="${block.icon}"></i> ${block.name} <i class="fas fa-grip-vertical"></i>`;
        blockElement.appendChild(header);

        // Create block content
        const content = document.createElement('div');
        content.className = 'block-content';

        block.inputs.forEach(input => {
            const label = document.createElement('div');
            label.className = 'block-label';
            label.textContent = input.name + ':';
            content.appendChild(label);

            if (input.type === 'select') {
                const select = document.createElement('select');
                select.className = 'block-select';
                input.options.forEach(option => {
                    const optionElement = document.createElement('option');
                    optionElement.value = option.value;
                    optionElement.textContent = option.label;
                    select.appendChild(optionElement);
                });
                select.value = input.default;
                content.appendChild(select);
            } else {
                const inputElement = document.createElement('input');
                inputElement.type = input.type;
                inputElement.className = 'block-input';
                inputElement.placeholder = input.placeholder;
                inputElement.value = input.default;
                content.appendChild(inputElement);
            }
        });

        blockElement.appendChild(content);
        return blockElement;
    }

    initializePaletteDragEvents() {
        document.querySelectorAll('.block[draggable="true"]').forEach(block => {
            block.addEventListener('dragstart', (e) => this.handleDragStart(e));
        });
    }

    initializeEventListeners() {
        // Canvas events
        this.canvas.addEventListener('dragover', (e) => this.handleDragOver(e));
        this.canvas.addEventListener('drop', (e) => this.handleDrop(e));
        this.canvas.addEventListener('click', (e) => this.handleCanvasClick(e));
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        
        // Window events
        window.addEventListener('resize', () => this.updateMinimap());
    }

    handleDragStart(e) {
        const block = e.target;
        const blockData = {
            type: block.dataset.type,
            command: block.dataset.command,
            html: block.outerHTML
        };
        e.dataTransfer.setData('application/json', JSON.stringify(blockData));
        e.dataTransfer.effectAllowed = 'copy';
    }

    handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        this.canvas.classList.add('drag-over');
    }

    handleDrop(e) {
        e.preventDefault();
        this.canvas.classList.remove('drag-over');
        
        const blockData = JSON.parse(e.dataTransfer.getData('application/json'));
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left - this.panX) / this.zoom;
        const y = (e.clientY - rect.top - this.panY) / this.zoom;
        
        this.createBlock(blockData, x, y);
    }

    createBlock(blockData, x, y) {
        const blockId = `block_${this.blockCounter++}`;
        const blockElement = document.createElement('div');
        blockElement.className = `canvas-block block-type-${blockData.type}`;
        blockElement.id = blockId;
        blockElement.style.left = `${x}px`;
        blockElement.style.top = `${y}px`;
        
        // Parse the HTML and create a new block
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = blockData.html;
        const originalBlock = tempDiv.firstElementChild;
        
        // Create the block content
        const header = originalBlock.querySelector('.block-header').cloneNode(true);
        const content = originalBlock.querySelector('.block-content').cloneNode(true);
        
        // Remove the grip icon from the header
        const gripIcon = header.querySelector('.fa-grip-vertical');
        if (gripIcon) gripIcon.remove();
        
        // Add connection points
        const topConnector = document.createElement('div');
        topConnector.className = 'connection-point top';
        topConnector.dataset.blockId = blockId;
        topConnector.dataset.connectionType = 'output';
        
        const bottomConnector = document.createElement('div');
        bottomConnector.className = 'connection-point bottom';
        bottomConnector.dataset.blockId = blockId;
        bottomConnector.dataset.connectionType = 'input';
        
        blockElement.appendChild(topConnector);
        blockElement.appendChild(header);
        blockElement.appendChild(content);
        blockElement.appendChild(bottomConnector);
        
        this.canvas.appendChild(blockElement);
        
        // Store block data
        this.blocks.push({
            id: blockId,
            element: blockElement,
            data: blockData,
            x: x,
            y: y
        });
        
        this.addBlockEventListeners(blockElement, blockData);
        this.updateCodePreview();
        this.updateMinimap();
    }

    addBlockEventListeners(blockElement, blockData) {
        // Make block draggable
        blockElement.addEventListener('mousedown', (e) => this.startBlockDrag(blockElement, e));
        
        // Connection points
        blockElement.querySelectorAll('.connection-point').forEach(connector => {
            connector.addEventListener('mousedown', (e) => this.startConnection(connector, e));
        });
        
        // Selection
        blockElement.addEventListener('click', (e) => {
            e.stopPropagation();
            this.selectBlock(blockElement);
        });
    }

    startBlockDrag(blockElement, e) {
        if (e.target.classList.contains('connection-point')) return;
        
        this.draggedBlock = blockElement;
        this.dragOffsetX = e.clientX - blockElement.offsetLeft;
        this.dragOffsetY = e.clientY - blockElement.offsetTop;
        
        document.addEventListener('mousemove', this.handleBlockDrag);
        document.addEventListener('mouseup', this.stopBlockDrag);
    }

    handleBlockDrag = (e) => {
        if (!this.draggedBlock) return;
        
        const x = (e.clientX - this.dragOffsetX - this.panX) / this.zoom;
        const y = (e.clientY - this.dragOffsetY - this.panY) / this.zoom;
        
        this.draggedBlock.style.left = `${x}px`;
        this.draggedBlock.style.top = `${y}px`;
        
        // Update block data
        const block = this.blocks.find(b => b.element === this.draggedBlock);
        if (block) {
            block.x = x;
            block.y = y;
        }
        
        this.updateConnections();
        this.updateMinimap();
    }

    stopBlockDrag = () => {
        this.draggedBlock = null;
        document.removeEventListener('mousemove', this.handleBlockDrag);
        document.removeEventListener('mouseup', this.stopBlockDrag);
    }

    startConnection(connector, e) {
        e.stopPropagation();
        this.connectionStart = connector;
        
        document.addEventListener('mousemove', this.handleConnectionDrag);
        document.addEventListener('mouseup', this.stopConnectionDrag);
    }

    handleConnectionDrag = (e) => {
        if (!this.connectionStart) return;
        
        // Draw temporary connection line
        const rect = this.canvas.getBoundingClientRect();
        const startRect = this.connectionStart.getBoundingClientRect();
        const startX = startRect.left + startRect.width / 2 - rect.left;
        const startY = startRect.top + startRect.height / 2 - rect.top;
        
        // Clear previous temporary line
        const existingLine = this.canvas.querySelector('.temp-connection');
        if (existingLine) existingLine.remove();
        
        // Draw new temporary line
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', startX);
        line.setAttribute('y1', startY);
        line.setAttribute('x2', e.clientX - rect.left);
        line.setAttribute('y2', e.clientY - rect.top);
        line.setAttribute('stroke', '#007bff');
        line.setAttribute('stroke-width', '2');
        line.classList.add('temp-connection');
        
        const svg = this.canvas.querySelector('svg') || this.createSVG();
        svg.appendChild(line);
    }

    stopConnectionDrag = (e) => {
        if (!this.connectionStart) return;
        
        // Remove temporary line
        const tempLine = this.canvas.querySelector('.temp-connection');
        if (tempLine) tempLine.remove();
        
        // Check if dropped on another connection point
        const element = document.elementFromPoint(e.clientX, e.clientY);
        const targetConnector = element?.closest('.connection-point');
        
        if (targetConnector && targetConnector !== this.connectionStart) {
            this.createConnection(this.connectionStart, targetConnector);
        }
        
        this.connectionStart = null;
        document.removeEventListener('mousemove', this.handleConnectionDrag);
        document.removeEventListener('mouseup', this.stopConnectionDrag);
    }

    createConnection(fromConnector, toConnector) {
        const connection = {
            from: fromConnector.dataset.blockId,
            to: toConnector.dataset.blockId,
            fromConnector: fromConnector,
            toConnector: toConnector
        };
        
        this.connections.push(connection);
        this.drawConnection(connection);
        this.updateCodePreview();
    }

    drawConnection(connection) {
        const svg = this.canvas.querySelector('svg') || this.createSVG();
        
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('stroke', '#007bff');
        line.setAttribute('stroke-width', '2');
        line.classList.add('connection-line');
        line.dataset.connectionId = `${connection.from}-${connection.to}`;
        
        svg.appendChild(line);
        this.updateConnectionPosition(connection);
    }

    updateConnectionPosition(connection) {
        const line = this.canvas.querySelector(`[data-connection-id="${connection.from}-${connection.to}"]`);
        if (!line) return;
        
        const rect = this.canvas.getBoundingClientRect();
        const fromRect = connection.fromConnector.getBoundingClientRect();
        const toRect = connection.toConnector.getBoundingClientRect();
        
        const fromX = fromRect.left + fromRect.width / 2 - rect.left;
        const fromY = fromRect.top + fromRect.height / 2 - rect.top;
        const toX = toRect.left + toRect.width / 2 - rect.left;
        const toY = toRect.top + toRect.height / 2 - rect.top;
        
        line.setAttribute('x1', fromX);
        line.setAttribute('y1', fromY);
        line.setAttribute('x2', toX);
        line.setAttribute('y2', toY);
    }

    updateConnections() {
        this.connections.forEach(connection => {
            this.updateConnectionPosition(connection);
        });
    }

    createSVG() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.style.position = 'absolute';
        svg.style.top = '0';
        svg.style.left = '0';
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.pointerEvents = 'none';
        svg.style.zIndex = '1';
        this.canvas.appendChild(svg);
        return svg;
    }

    selectBlock(blockElement) {
        // Remove previous selection
        this.canvas.querySelectorAll('.canvas-block').forEach(block => {
            block.classList.remove('selected');
        });
        
        // Add selection to current block
        blockElement.classList.add('selected');
        this.selectedBlock = blockElement;
    }

    handleCanvasClick(e) {
        if (e.target === this.canvas) {
            this.selectBlock(null);
        }
    }

    handleKeyDown(e) {
        if (e.key === 'Delete' && this.selectedBlock) {
            this.deleteBlock(this.selectedBlock);
        }
    }

    deleteBlock(blockElement) {
        const blockId = blockElement.id;
        
        // Remove connections
        this.connections = this.connections.filter(connection => {
            if (connection.from === blockId || connection.to === blockId) {
                const line = this.canvas.querySelector(`[data-connection-id="${connection.from}-${connection.to}"]`);
                if (line) line.remove();
                return false;
            }
            return true;
        });
        
        // Remove block
        this.blocks = this.blocks.filter(block => block.id !== blockId);
        blockElement.remove();
        
        this.selectedBlock = null;
        this.updateCodePreview();
        this.updateMinimap();
    }

    generateLuaCode() {
        if (this.blocks.length === 0) {
            return "-- No blocks to generate code from\n-- Drag blocks to start building your behavior";
        }

        const executionOrder = this.getExecutionOrder();
        let code = "-- Generated by GameGuru MAX Behavior Editor\n";
        code += "-- Behavior: Custom Behavior\n\n";
        code += "function custom_behavior(e)\n";
        code += "    -- This function will be called for the entity\n";
        code += "    local entity = e\n\n";

        executionOrder.forEach(blockId => {
            const block = this.blocks.find(b => b.id === blockId);
            if (block) {
                code += this.generateBlockCode(block);
            }
        });

        code += "\nend\n\n";
        code += "-- Register the behavior\n";
        code += "-- Add this to your entity's behavior list";

        return code;
    }

    getExecutionOrder() {
        // Simple topological sort for execution order
        const visited = new Set();
        const order = [];
        
        const visit = (blockId) => {
            if (visited.has(blockId)) return;
            visited.add(blockId);
            
            // Find all blocks that this block connects to
            this.connections.forEach(connection => {
                if (connection.from === blockId) {
                    visit(connection.to);
                }
            });
            
            order.unshift(blockId);
        };
        
        this.blocks.forEach(block => {
            if (!visited.has(block.id)) {
                visit(block.id);
            }
        });
        
        return order;
    }

    generateBlockCode(block) {
        const blockData = block.data;
        let code = `    -- ${blockData.command}\n`;
        
        // Get input values
        const inputs = [];
        const content = block.element.querySelector('.block-content');
        if (content) {
            content.querySelectorAll('input, select').forEach((input, index) => {
                inputs.push(input.value);
            });
        }
        
        // Generate Lua code based on command
        switch (blockData.command) {
            case 'SetEntityPosition':
                code += `    SetEntityPosition(entity, ${inputs[0] || 0}, ${inputs[1] || 0}, ${inputs[2] || 0})\n`;
                break;
            case 'MoveForward':
                code += `    MoveForward(entity, ${inputs[1] || 10})\n`;
                break;
            case 'RotateY':
                code += `    RotateY(entity, ${inputs[1] || 90})\n`;
                break;
            case 'PlayAnimation':
                code += `    PlayAnimation(entity)\n`;
                code += `    SetAnimationName(entity, "${inputs[1] || 'idle'}")\n`;
                break;
            case 'Wait':
                code += `    -- Wait for ${inputs[0] || 1000} milliseconds\n`;
                code += `    -- Note: This would need to be implemented with a timer\n`;
                break;
            default:
                code += `    -- ${blockData.command} with parameters: ${inputs.join(', ')}\n`;
        }
        
        code += '\n';
        return code;
    }

    updateCodePreview() {
        const codeElement = document.getElementById('luaCode');
        codeElement.textContent = this.generateLuaCode();
    }

    updateMinimap() {
        const minimapBlocks = document.getElementById('minimapBlocks');
        const minimapViewport = document.getElementById('minimapViewport');
        
        if (!minimapBlocks || !minimapViewport) return;
        
        minimapBlocks.innerHTML = '';
        
        this.blocks.forEach(block => {
            const minimapBlock = document.createElement('div');
            minimapBlock.className = 'minimap-block';
            minimapBlock.style.left = `${block.x * 0.1}px`;
            minimapBlock.style.top = `${block.y * 0.1}px`;
            minimapBlocks.appendChild(minimapBlock);
        });
        
        // Update viewport position
        minimapViewport.style.left = `${-this.panX * 0.1}px`;
        minimapViewport.style.top = `${-this.panY * 0.1}px`;
    }

    clearCanvas() {
        this.blocks = [];
        this.connections = [];
        this.selectedBlock = null;
        
        // Remove all blocks and connection lines
        this.canvas.querySelectorAll('.canvas-block').forEach(block => block.remove());
        this.canvas.querySelectorAll('.connection-line').forEach(line => line.remove());
        
        this.updateCodePreview();
        this.updateMinimap();
    }

    saveBehavior() {
        const modal = new bootstrap.Modal(document.getElementById('saveModal'));
        modal.show();
    }

    loadBehavior() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    try {
                        const data = JSON.parse(e.target.result);
                        this.loadBehaviorData(data);
                    } catch (error) {
                        alert('Error loading behavior file: ' + error.message);
                    }
                };
                reader.readAsText(file);
            }
        };
        input.click();
    }

    loadBehaviorData(data) {
        this.clearCanvas();
        
        // Load blocks
        data.blocks.forEach(blockData => {
            const block = {
                type: blockData.type,
                command: blockData.command,
                html: this.generateBlockHTML(blockData)
            };
            this.createBlock(block, blockData.x, blockData.y);
        });
        
        // Load connections
        data.connections.forEach(connectionData => {
            const fromBlock = this.blocks.find(b => b.id === connectionData.from);
            const toBlock = this.blocks.find(b => b.id === connectionData.to);
            
            if (fromBlock && toBlock) {
                const fromConnector = fromBlock.element.querySelector('.connection-point.bottom');
                const toConnector = toBlock.element.querySelector('.connection-point.top');
                
                if (fromConnector && toConnector) {
                    this.createConnection(fromConnector, toConnector);
                }
            }
        });
    }

    generateBlockHTML(blockData) {
        // This would generate the HTML for a block based on the saved data
        // For now, return a simple placeholder
        return `<div class="block"><div class="block-header">${blockData.command}</div><div class="block-content"></div></div>`;
    }

    exportLua() {
        const code = this.generateLuaCode();
        const blob = new Blob([code], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = 'behavior.lua';
        a.click();
        
        URL.revokeObjectURL(url);
    }

    copyToClipboard() {
        const code = this.generateLuaCode();
        navigator.clipboard.writeText(code).then(() => {
            // Show success message
            const button = document.querySelector('[onclick="copyToClipboard()"]');
            const originalText = button.innerHTML;
            button.innerHTML = '<i class="fas fa-check me-2"></i>Copied!';
            setTimeout(() => {
                button.innerHTML = originalText;
            }, 2000);
        }).catch(err => {
            console.error('Failed to copy: ', err);
            alert('Failed to copy to clipboard');
        });
    }

    zoomIn() {
        this.zoom = Math.min(this.zoom * 1.2, 3);
        this.updateCanvasTransform();
    }

    zoomOut() {
        this.zoom = Math.max(this.zoom / 1.2, 0.1);
        this.updateCanvasTransform();
    }

    resetZoom() {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.updateCanvasTransform();
    }

    updateCanvasTransform() {
        this.canvas.style.transform = `scale(${this.zoom}) translate(${this.panX}px, ${this.panY}px)`;
        this.updateConnections();
        this.updateMinimap();
    }
}

// Global functions for button clicks
let behaviorEditor;

function initializeEditor() {
    behaviorEditor = new BehaviorEditor();
}

function clearCanvas() {
    if (behaviorEditor) {
        behaviorEditor.clearCanvas();
    }
}

function saveBehavior() {
    if (behaviorEditor) {
        behaviorEditor.saveBehavior();
    }
}

function loadBehavior() {
    if (behaviorEditor) {
        behaviorEditor.loadBehavior();
    }
}

function exportLua() {
    if (behaviorEditor) {
        behaviorEditor.exportLua();
    }
}

function zoomIn() {
    if (behaviorEditor) {
        behaviorEditor.zoomIn();
    }
}

function zoomOut() {
    if (behaviorEditor) {
        behaviorEditor.zoomOut();
    }
}

function resetZoom() {
    if (behaviorEditor) {
        behaviorEditor.resetZoom();
    }
}

function confirmSave() {
    const name = document.getElementById('behaviorName').value;
    const description = document.getElementById('behaviorDescription').value;
    
    if (!name.trim()) {
        alert('Please enter a behavior name');
        return;
    }
    
    const behaviorData = {
        name: name,
        description: description,
        category: 'custom',
        blocks: behaviorEditor.blocks.map(block => ({
            type: block.data.type,
            command: block.data.command,
            x: block.x,
            y: block.y,
            inputs: Array.from(block.element.querySelectorAll('input, select')).map(input => input.value)
        })),
        connections: behaviorEditor.connections.map(connection => ({
            from: connection.from,
            to: connection.to
        })),
        luaCode: behaviorEditor.generateLuaCode()
    };
    
    const blob = new Blob([JSON.stringify(behaviorData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
    a.click();
    
    URL.revokeObjectURL(url);
    
    // Close modal
    const modal = bootstrap.Modal.getInstance(document.getElementById('saveModal'));
    modal.hide();
}

function copyToClipboard() {
    if (behaviorEditor) {
        behaviorEditor.copyToClipboard();
    }
}

// Initialize editor when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeEditor);
