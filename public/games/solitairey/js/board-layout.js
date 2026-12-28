define([], function () {
    function finiteNumber(value) {
        return typeof value === "number" && Number.isFinite(value);
    }

    function centerBoard(stacks, containerWidth, cardWidth) {
        if (
            !Array.isArray(stacks) ||
            !finiteNumber(containerWidth) ||
            containerWidth <= 0
        ) {
            return 0;
        }

        let min = Infinity;
        let max = -Infinity;
        const include = (left, width) => {
            if (!finiteNumber(left)) {
                return;
            }

            const itemWidth =
                finiteNumber(width) && width > 0 ? width : cardWidth;
            if (!finiteNumber(itemWidth) || itemWidth <= 0) {
                return;
            }

            min = Math.min(min, left);
            max = Math.max(max, left + itemWidth);
        };

        stacks.forEach((stack) => {
            include(stack.left, cardWidth);
            (stack.cards || []).forEach((card) => {
                card && include(card.left, card.width);
            });
        });

        if (!finiteNumber(min) || !finiteNumber(max)) {
            return 0;
        }

        const boundsWidth = max - min;
        const shift =
            boundsWidth > containerWidth
                ? -min
                : (containerWidth - boundsWidth) / 2 - min;

        if (shift === 0) {
            return 0;
        }

        const shiftItem = (item) => {
            if (!finiteNumber(item.left)) {
                return;
            }

            item.left += shift;
            item.node &&
                item.node.setStyle("left", `${Math.floor(item.left)}px`);
        };

        stacks.forEach((stack) => {
            shiftItem(stack);
            (stack.cards || []).forEach((card) => {
                card && shiftItem(card);
            });
        });

        return shift;
    }

    return { centerBoard: centerBoard };
});