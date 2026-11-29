package com.chulho.restaurant.service;

import com.chulho.restaurant.entity.Category;
import com.chulho.restaurant.exception.ResourceNotFoundException;
import com.chulho.restaurant.repository.CategoryRepository;
import com.chulho.restaurant.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final MenuItemRepository menuItemRepository;

    public List<Category> getAll(boolean includeInactive) {
        return categoryRepository.findAll().stream()
                .filter(c -> includeInactive || Boolean.TRUE.equals(c.getActive()))
                .toList();
    }

    public Category getById(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
    }

    public Category create(Category category) {
        category.setId(null);
        category.setName(category.getName().trim());
        category.setActive(true);
        return categoryRepository.save(category);
    }

    public Category update(Long id, Category updated) {
        Category existing = getById(id);
        existing.setName(updated.getName().trim());
        if (updated.getActive() != null) {
            existing.setActive(updated.getActive());
        }
        return categoryRepository.save(existing);
    }

    /** Deletes an unused category; a category that still has menu items is deactivated instead. */
    @Transactional
    public String delete(Long id) {
        Category category = getById(id);
        if (menuItemRepository.countByCategoryId(id) > 0) {
            category.setActive(false);
            categoryRepository.save(category);
            return "DEACTIVATED";
        }
        categoryRepository.delete(category);
        return "DELETED";
    }
}
